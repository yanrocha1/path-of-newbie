import { isStorageWhole } from '../settings/kept-storage'
import { asObject, savedAnswers, savedAtlas, savedTrees, textsIn } from './atlas-saved'
import { OLD_ID, type KeptAtlas } from './atlas-whose'

/** What this PC keeps of the Atlas of each build, in a file of the app's data. */
export type KeptPoints = {
  readonly atlases: Readonly<Record<string, KeptAtlas>>
  /** Which one each build uses, by its exact names. Older versions kept only the character's key. */
  readonly of: Readonly<Record<string, string>>
  /** The builds that went on with an Atlas without asking, and the level it had before each. */
  readonly guessed: Readonly<Record<string, number>>
  /** The person asked to be forgotten: the AI hears of no Atlas until they are back at it. */
  readonly untold: boolean
  /** The person read that an earlier file was damaged. */
  readonly lossSeen?: boolean
  /** By character, those the person said have another Atlas. */
  readonly apart?: Readonly<Record<string, readonly string[]>>
}

export const NO_POINTS: KeptPoints = {
  atlases: {},
  of: {},
  guessed: {},
  untold: false,
  lossSeen: undefined,
  apart: undefined
}

/** Until 0.2.1 it was in the window's storage, which reaches the disk only seconds later. */
const WINDOW_KEY = 'poe2.atlas.v3'
/** Before each build had its own: one Atlas and one set of answers for all of them. */
const OLD_PROGRESS_KEY = 'poe2.atlas.v2'
const OLD_ANSWERS_KEY = 'poe2.atlas-answers.v1'

function parsed(raw: string | null): object | null {
  try {
    return raw === null ? null : asObject(JSON.parse(raw))
  } catch {
    return null
  }
}

/** Field by field; null when it is not there or is damaged. */
export function pointsIn(raw: string | null): KeptPoints | null {
  const kept: Partial<Record<keyof KeptPoints, unknown>> | null = parsed(raw)
  if (!kept) {
    return null
  }
  const atlases = Object.entries(asObject(kept.atlases)).map(([id, atlas]) => [
    id,
    savedAtlas(atlas)
  ])
  const of = Object.entries(asObject(kept.of)).filter(([, id]) => typeof id === 'string')
  const guessed = Object.entries(asObject(kept.guessed)).filter(
    ([, level]) => typeof level === 'number'
  )
  const apart = Object.entries(asObject(kept.apart)).map(([who, all]) => [who, textsIn(all)])
  return {
    atlases: Object.fromEntries(atlases),
    of: Object.fromEntries(of),
    guessed: Object.fromEntries(guessed),
    untold: kept.untold === true,
    lossSeen: kept.lossSeen === true || undefined,
    apart: apart.length > 0 ? Object.fromEntries(apart) : undefined
  }
}

function pointsInWindow(): KeptPoints | null {
  const kept = pointsIn(localStorage.getItem(WINDOW_KEY))
  if (kept) {
    return kept
  }
  const trees = parsed(localStorage.getItem(OLD_PROGRESS_KEY))
  const answers = parsed(localStorage.getItem(OLD_ANSWERS_KEY))
  // What an old copy has goes to the first build that opens the Atlas.
  const old = { label: '', trees: savedTrees(trees), answers: savedAnswers(answers) }
  return trees || answers ? { ...NO_POINTS, atlases: { [OLD_ID]: old } } : null
}

/** The window still has the only copy: it goes once the file was read back as written. */
let isOnlyInWindow = false

function dropWindowCopy(): void {
  isOnlyInWindow = false
  for (const key of [WINDOW_KEY, OLD_PROGRESS_KEY, OLD_ANSWERS_KEY]) {
    localStorage.removeItem(key)
  }
}

/** A copy of the storage that waits to be put back may have the points. One that never opens will
 *  not give them either, so in the end the Atlas opens without it. */
const LAST_TRY = 3

export type PointsRead = {
  points: KeptPoints
  /** They are not in the file yet. */
  areOld: boolean
  hasDamaged: boolean
}

/** The file wins: the window's copy is only read while there is no file. Null when the window is
 *  opening anew. Throws while the file is there and does not open. */
export async function readPoints(tries: number): Promise<PointsRead | null> {
  const { text, hasDamaged } = await window.api.poe2Atlas.readPoints()
  const isWhole = await isStorageWhole().catch((error: unknown) => {
    if (tries < LAST_TRY) {
      throw error
    }
    return true
  })
  if (!isWhole) {
    return null
  }
  const inFile = pointsIn(text)
  if (inFile) {
    dropWindowCopy()
    return { points: inFile, areOld: false, hasDamaged }
  }
  const inWindow = pointsInWindow()
  isOnlyInWindow = inWindow !== null
  return { points: inWindow ?? NO_POINTS, areOld: isOnlyInWindow || hasDamaged, hasDamaged }
}

/** True once this text, or a newer one, is on the disk. `forgetting`: and the copy of a damaged file
 *  has no answers either. */
export async function keepPoints(text: string, forgetting: boolean): Promise<boolean> {
  try {
    await window.api.poe2Atlas.keepPoints(text, forgetting)
    if (isOnlyInWindow && (await window.api.poe2Atlas.readPoints()).text === text) {
      dropWindowCopy()
    }
    return true
  } catch (error) {
    console.error('[poe2] the Atlas was not saved', error)
    return false
  }
}
