import { randomUUID } from 'node:crypto'
import { buildName } from '../../../shared/poe2/build/build-name'
import { buildsInPage, MAX_PAGE_BYTES } from '../../../shared/poe2/build/page-builds'
import type { AttachedBuildFacts } from '../../../shared/poe2/attachments'
import type { ReadBuild } from '../build/build-files'
import { MAX_PLANNER_FILE_BYTES, MAX_POB_XML_BYTES } from '../build/build-limits'
import type { BuildReader } from '../build/build-reader'
import { isZipFile, MAX_BUILD_ZIP_BYTES, textsInZip } from '../build/build-zip'
import { isPlannerFile, type BuildFile } from '../build/pob-file'
import { isPage, textIn } from './attachment-rules'

export type AttachedReader = Pick<BuildReader, 'text' | 'code' | 'link' | 'phases'>

/** One build of an attached file. */
export type AttachedBuild = {
  readonly name: string
  /** Null for a link: only the AI's use of it opens a site. */
  readonly facts: ReadBuild | null
  readonly read: () => Promise<ReadBuild>
}

const CODE_ALONE = /^[\w+/=-]{80,}$/
const POB_TEXT = /^\uFEFF?\s*(?:<\?xml[^>]{0,200}>\s*)?<PathOfBuilding2?[\s>]/
const isInZip = (name: string): boolean => /\.(?:build|xml|x?html?)$/i.test(name)
const nothing = (): null => null

const known = (build: ReadBuild): AttachedBuild => ({
  name: buildName(build.build),
  facts: build,
  read: async () => build
})

async function inText(
  { fileName, text }: BuildFile,
  reader: AttachedReader
): Promise<AttachedBuild[]> {
  if (isPage(fileName)) {
    if (text.length > MAX_PAGE_BYTES) {
      return []
    }
    const found = await Promise.all(
      buildsInPage(text).map(async ({ name, source }) => {
        if (source.startsWith('https:')) {
          return { name, facts: null, read: () => reader.link(source) }
        }
        const read = await reader.code(source).catch(nothing)
        return read && { ...known(read), name: name || buildName(read.build) }
      })
    )
    return found.filter((one) => one !== null)
  }
  const isPlanner = isPlannerFile(fileName)
  const isPob = POB_TEXT.test(text.slice(0, 1000))
  const written = text.trim()
  const read =
    text.length > (isPlanner ? MAX_PLANNER_FILE_BYTES : MAX_POB_XML_BYTES)
      ? null
      : isPlanner || isPob
        ? await reader.text(text, fileName).catch(nothing)
        : CODE_ALONE.test(written)
          ? await reader.code(written).catch(nothing)
          : null
  return read ? [known(read)] : []
}

async function inZip(bytes: Uint8Array, reader: AttachedReader): Promise<AttachedBuild[]> {
  let files: readonly BuildFile[]
  try {
    ;({ files } = textsInZip(bytes, isInZip))
  } catch {
    return []
  }
  const phases = files.filter(({ fileName }) => isPlannerFile(fileName))
  if (phases.length > 1 && phases.length === files.length) {
    // The phases of one guide are one build; of others, each is its own.
    const whole = await reader
      .phases(phases.map((file) => ({ id: randomUUID(), guide: '', ...file })))
      .catch(nothing)
    if (whole) {
      return [known(whole)]
    }
  }
  const found: AttachedBuild[] = []
  for (const file of files) {
    found.push(...(await inText(file, reader)))
  }
  return found
}

/** The builds a file holds, read here with no site called; none for any other file. */
export async function buildsInFile(
  fileName: string,
  bytes: Uint8Array,
  reader: AttachedReader
): Promise<readonly AttachedBuild[]> {
  if (isZipFile(fileName)) {
    return bytes.byteLength > MAX_BUILD_ZIP_BYTES ? [] : inZip(bytes, reader)
  }
  const text = textIn(bytes)
  return text === null ? [] : inText({ fileName, text }, reader)
}

export function factsOfBuilds(builds: readonly AttachedBuild[]): AttachedBuildFacts | undefined {
  const [first] = builds
  if (!first) {
    return undefined
  }
  const build = first.facts?.build
  const { className = '', ascendancy = '' } = build?.character ?? {}
  return {
    name: first.name,
    character: ascendancy === 'None' ? className : ascendancy || className,
    // The game's planner never says the level of the character.
    level: build && build.source.kind !== 'planner' ? build.character.level : null,
    count: builds.length
  }
}
