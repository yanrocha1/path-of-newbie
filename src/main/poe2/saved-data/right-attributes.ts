import path from 'node:path'
import { isPoe2Build, type Poe2Build } from '../../../shared/poe2/build'
import { attributesAgain, madeOfText, type KeptText } from '../build/attributes-again'
import { BroughtBuilds } from '../build/brought-builds'
import { NOTES_READ } from '../build/build-files'
import { POE2_BUILD_STORAGE_FILE } from '../build/kept-list'
import { aloneAs, partFilesIn, type PartFile } from '../build/part-files'
import type { PlannerGameData } from '../build/planner-game-data'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { PATH_FILE, PATHS_FOLDER, PRISTINE } from '../paths/path-files'
import { POE2_PLANS_FILE } from '../plan/plan-shelf'
import { POE2_SWAPS_FILE } from '../swap/swap-history'
import { isMissing, readText, writeTogether } from './held-files'
import { copyTime, listCopies, makeCopy } from './safe-copies'
import { at, besideBuild, otherBuildsFiles } from './saved-files'

type Kept = {
  readonly file: string
  readonly raw: Record<string, unknown>
  readonly build: Poe2Build
  readonly xml: string
  readonly parts: readonly PartFile[] | undefined
}
type Again = ReturnType<typeof attributesAgain>

async function jsonIn(folder: string, file: string): Promise<unknown> {
  try {
    return JSON.parse(await readText(at(folder, file)))
  } catch (error) {
    if (isMissing(error) || error instanceof SyntaxError) {
      return null
    }
    throw error
  }
}

/** The build of the guide's planner in a file, with its text; null for any other. */
async function keptIn(folder: string, file: string): Promise<Kept | null> {
  const raw = await jsonIn(folder, file)
  if (!isPoe2Build(raw) || raw.source.kind !== 'planner') {
    return null
  }
  const { xml, partFiles, ...build }: Poe2Build & { xml?: unknown; partFiles?: unknown } = raw
  return typeof xml === 'string'
    ? { file, raw: { ...raw }, build, xml, parts: partFilesIn(partFiles) }
    : null
}

/** A swap or a path of a build has its stages; another version of the guide mostly has others. */
const stagesOf = ({ build }: Kept): string => build.sets.trees.map(({ title }) => title).join('\n')

const isRead = ({ raw }: Kept): boolean => Number(raw.notesRead) >= NOTES_READ
const baseOf = (file: string): string => {
  const inPaths = file.indexOf(`${PATHS_FOLDER}/`)
  return inPaths === -1 ? besideBuild(file, '') : file.slice(0, inPaths)
}

/** Every build's text in what is kept beside a build, right, and with it whatever names one of them. */
function rightWithin(value: unknown, again: Again, prints: Map<string, string>): unknown {
  const textsRight = (one: unknown): unknown => {
    if (Array.isArray(one)) {
      return one.map(textsRight)
    }
    if (!one || typeof one !== 'object') {
      return one
    }
    const all = Object.fromEntries(Object.entries(one).map(([key, in_]) => [key, textsRight(in_)]))
    if (typeof all.xml !== 'string') {
      return all
    }
    const { build } = all
    const right = rightText(
      { xml: all.xml, build: isPoe2Build(build) ? build : null },
      again,
      prints
    )
    return { ...all, xml: right.xml, ...(right.build && { build: right.build }) }
  }
  const named = (one: unknown): unknown =>
    typeof one === 'string'
      ? (prints.get(one) ?? one)
      : Array.isArray(one)
        ? one.map(named)
        : one && typeof one === 'object'
          ? Object.fromEntries(Object.entries(one).map(([key, in_]) => [key, named(in_)]))
          : one
  return named(textsRight(value))
}

function rightText(kept: KeptText, again: Again, prints: Map<string, string>): KeptText {
  const right = again(kept)
  if (right !== kept) {
    prints.set(fingerprintXml(kept.xml), fingerprintXml(right.xml))
  }
  return right
}

type Change = { readonly file: string; readonly value: unknown }

/** What is of one build, its paths and swaps among it. The build itself goes last: a stop before that
 *  begins this one again, and what was written by then is already right. */
async function changesOf(
  folder: string,
  builds: readonly Kept[],
  againOf: (one: Kept) => Again | null
): Promise<{ readonly beside: readonly Change[]; readonly own: readonly Change[] }> {
  const prints = new Map<string, string>()
  const own: Change[] = []
  const beside: Change[] = []
  const agains = new Map(builds.map((one) => [one, againOf(one)]))
  const right = builds.map((one) => {
    const again = agains.get(one)
    return { one, text: again && !isRead(one) ? rightText(one, again, prints) : one }
  })
  for (const { one, text } of right) {
    if (!isRead(one)) {
      own.push({
        file: one.file,
        value: { ...one.raw, ...text.build, xml: text.xml, notesRead: NOTES_READ }
      })
    }
    const again = agains.get(one)
    if (again) {
      for (const name of [POE2_SWAPS_FILE, POE2_PLANS_FILE]) {
        const file = besideBuild(one.file, name)
        const was = await jsonIn(folder, file)
        const is = was && rightWithin(was, again, prints)
        if (was && JSON.stringify(is) !== JSON.stringify(was)) {
          beside.push({ file, value: is })
        }
      }
    }
  }
  for (const { one, text } of right) {
    const file = besideBuild(one.file, PATH_FILE)
    const was = await jsonIn(folder, file)
    if (was && typeof was === 'object') {
      const over = 'over' in was ? prints.get(String(was.over)) : undefined
      // Its numbers were those of the build as it was: they are measured again when asked for.
      const isMoved = over !== undefined || text.xml !== one.xml
      if (isMoved) {
        beside.push({
          file,
          value: { ...was, ...(over && { over }), before: null, after: null }
        })
      }
    }
  }
  return { beside, own: own.toSorted((a, b) => Number(isPristine(b)) - Number(isPristine(a))) }
}

const isPristine = ({ file }: Change): boolean => file.includes(`${PATHS_FOLDER}/${PRISTINE}/`)

/** The builds kept before the app read a guide's notes right get their attributes, once, from the texts
 *  they came from. Runs after the copy of what is saved and before anything reads it. What has no text
 *  stays as it is, and nothing that goes wrong here keeps the person out. */
export async function rightAttributes(options: {
  readonly folder: string
  readonly version: string
  readonly game: () => Promise<PlannerGameData>
  /** When this opening began: a copy made since then is of what is there now. */
  readonly since: Date
}): Promise<void> {
  const { folder, version, since } = options
  try {
    const files = [
      POE2_BUILD_STORAGE_FILE,
      ...(await otherBuildsFiles(folder)).filter(
        (file) => path.posix.basename(file) === POE2_BUILD_STORAGE_FILE
      )
    ]
    const kept: Kept[] = []
    for (const file of files) {
      const one = await keptIn(folder, file)
      kept.push(...(one ? [one] : []))
    }
    const old = kept.filter((one) => !isRead(one))
    if (old.length === 0) {
      return
    }
    const texts = old.every(({ parts }) => parts)
      ? []
      : await new BroughtBuilds(folder, options.game).texts()
    if (texts.length === 0 && kept.every(({ parts }) => !parts)) {
      return
    }
    const game = await options.game()
    const brought = texts.map((came) => ({ came, isOf: madeOfText(came.text, game) }))
    let isCopied = false
    const keepCopy = async (): Promise<void> => {
      const [newest] = isCopied ? [] : await listCopies(folder)
      const second = Math.floor(since.getTime() / 1000) * 1000
      if (!isCopied && !(newest && Date.parse(copyTime(newest) ?? '') >= second)) {
        await makeCopy(folder, version)
      }
      isCopied = true
    }
    for (const base of new Set(old.map(({ file }) => baseOf(file)))) {
      const builds = kept.filter(({ file }) => baseOf(file) === base)
      const againBy = new Map<readonly PartFile[], Again>()
      const partsOf = ({ parts, xml }: Kept): readonly PartFile[] | undefined => {
        const found = parts ? undefined : brought.find(({ isOf }) => isOf(xml))
        return found ? [aloneAs({ ...found.came, id: `kept-${base}` }, game)] : parts
      }
      const againOf = (one: Kept): Again | null => {
        const others = builds.filter(
          (other) =>
            other.build.source.importedAt === one.build.source.importedAt &&
            stagesOf(other) === stagesOf(one)
        )
        const from = partsOf(one) ?? others.map(partsOf).find(Boolean)
        if (!from) {
          return null
        }
        const again = againBy.get(from) ?? attributesAgain(from, game)
        againBy.set(from, again)
        return again
      }
      let changes: Awaited<ReturnType<typeof changesOf>>
      try {
        changes = await changesOf(folder, builds, againOf)
      } catch (error) {
        console.error('[poe2] the attributes of a kept build were not read again', error)
        continue
      }
      // Without a copy no build is changed, and the others would not get one either.
      await keepCopy()
      await writeTogether(
        [...changes.beside, ...changes.own].map(({ file, value }) => ({
          file: at(folder, file),
          text: JSON.stringify(value)
        }))
      ).catch((error: unknown) => {
        console.error('[poe2] the attributes of a kept build were not written', error)
      })
    }
  } catch (error) {
    console.error('[poe2] the attributes of the kept builds were not read again', error)
  }
}
