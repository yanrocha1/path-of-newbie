import { lstat, mkdir, open, rm } from 'node:fs/promises'
import path from 'node:path'
import { isDefinitiveAbsence } from '../../../shared/errors/definitive-filesystem-absence'
import { isPoe2Build, type Poe2Build, type Poe2BuildItem } from '../../../shared/poe2/build'
import { putInPlace, readText } from '../saved-data/held-files'
import { POE2_BUILD_OLD_XML_FILE, POE2_BUILD_STORAGE_FILE } from './kept-list'
import { partFilesIn, type PartFile } from './part-files'
import { parsePob2Xml } from './pob-parser'

// The file one build is kept in, inside the folder of that build.

/** The build and the text it came from, always of the same one. */
export type ReadBuild = {
  readonly build: Poe2Build
  readonly xml: string
  /** The files of the game's planner it was made of, as they came. */
  readonly files?: readonly PartFile[] | undefined
  /** Its notes were read as an older version did, and still wait for `right-attributes.ts`. */
  readonly isReadBefore?: true
}
/** `xml` is null for one whose text was lost. */
export type SavedBuild = Omit<ReadBuild, 'xml'> & { readonly xml: string | null }

/** `force` covers a missing file, but a folder that is itself a file fails under a different error
 *  name in each system and runtime, so the disk is asked whether anything is there. */
export async function removeOldText(folder: string): Promise<void> {
  const filePath = path.join(folder, POE2_BUILD_OLD_XML_FILE)
  try {
    await rm(filePath, { force: true })
  } catch (error) {
    const absent = await lstat(filePath).then(() => false, isDefinitiveAbsence)
    if (!absent) {
      throw error
    }
  }
}

/** A build saved before the items' headers were kept is read again from its own text. */
function withHeaders(build: Poe2Build, xml: string): Poe2Build {
  const items = build.sets.items.flatMap(({ slots, jewelSockets }) =>
    [slots, jewelSockets].flatMap(Object.values<Poe2BuildItem>)
  )
  if (items.every((item) => item.header)) {
    return build
  }
  try {
    return parsePob2Xml(xml, build.source)
  } catch {
    return build
  }
}

/** Raised when the notes of a guide are read in a better way: a build kept with less is read again, once,
 *  by `saved-data/right-attributes.ts`. */
export const NOTES_READ = 1

/** One rename is the whole change: a stop at any moment leaves the old build or the new one. */
async function replaceFile(filePath: string, text: string): Promise<void> {
  const temporary = `${filePath}.tmp`
  const file = await open(temporary, 'w')
  try {
    await file.writeFile(text, 'utf8')
    await file.sync()
  } finally {
    await file.close()
  }
  await putInPlace(temporary, filePath)
}

export async function writeBuild(
  folder: string,
  { build, xml, files, isReadBefore }: ReadBuild
): Promise<void> {
  await mkdir(folder, { recursive: true })
  await replaceFile(
    path.join(folder, POE2_BUILD_STORAGE_FILE),
    JSON.stringify({
      ...build,
      xml,
      ...(files && { partFiles: files }),
      ...(build.source.kind === 'planner' && !isReadBefore && { notesRead: NOTES_READ })
    })
  )
  // Never read again: what was just written has its own text.
  await rm(path.join(folder, POE2_BUILD_OLD_XML_FILE), { force: true }).catch(() => undefined)
}

/** Saved as two files, which a stop between them left of two different builds. The numbers come
 *  from the text, so the build is read from it again. */
async function withOldText(folder: string, build: Poe2Build): Promise<SavedBuild> {
  try {
    const xml = await readText(path.join(folder, POE2_BUILD_OLD_XML_FILE))
    return { build: parsePob2Xml(xml, build.source), xml }
  } catch {
    return { build, xml: null }
  }
}

/** Null for one that is missing or damaged. */
export async function readBuildIn(folder: string): Promise<SavedBuild | null> {
  try {
    const text = await readText(path.join(folder, POE2_BUILD_STORAGE_FILE))
    const parsed: unknown = JSON.parse(text)
    if (!isPoe2Build(parsed)) {
      return null
    }
    const {
      xml,
      partFiles,
      notesRead,
      ...build
    }: Poe2Build & { xml?: unknown; partFiles?: unknown; notesRead?: unknown } = parsed
    const files = partFilesIn(partFiles)
    return typeof xml === 'string'
      ? {
          build: withHeaders(build, xml),
          xml,
          ...(files && { files }),
          ...(build.source.kind === 'planner' &&
            !(Number(notesRead) >= NOTES_READ) && { isReadBefore: true })
        }
      : await withOldText(folder, build)
  } catch {
    return null
  }
}
