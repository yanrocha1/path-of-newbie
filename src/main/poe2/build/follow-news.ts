import { randomUUID } from 'node:crypto'
import path from 'node:path'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { FollowNews } from '../../../shared/poe2/followed-build'
import { fingerprintXml } from '../engine/pob-engine-xml'
import type { KeptSwap } from '../swap/swap-history'
import { closeness } from './another-build'
import type { FollowedFile } from './follow-file'
import type { OriginalStore } from './original-store'
import { parsePob2Xml } from './pob-parser'
import { whichBuild } from './rested-builds'
import {
  bringsBack,
  contentKey,
  isSameBuild,
  missingSwaps,
  skillUses,
  undoneSwap
} from './same-build'

const MOST_UNDONE = 20
/** Of 2. With less than this in common, taking the file out of the person's swaps may lose their build. */
const FAR = 1

export type ReadBuild = {
  readonly xml: string
  readonly build: Poe2Build
  readonly content: string
}
/** `over`: the text of the build it was compared with, the only one it may replace. */
export type PendingBuild = ReadBuild & { readonly over: string; readonly news: FollowNews }

/** `content` is in the build here from now on, without any swap accepted before. */
export const cameIn = (followed: FollowedFile, content: string): FollowedFile => ({
  ...followed,
  seen: content,
  base: content,
  refused: null,
  refusedFor: [],
  undone: [],
  readAt: new Date().toISOString()
})

export const newlyFollowed = (place: string, of: string, content: string): FollowedFile => {
  const file = { place: path.normalize(place), of, readAt: '', refused: null, undone: [] }
  return cameIn({ ...file, seen: '', base: '', refusedFor: [] }, content)
}

export const nameOf = (place: string): string => path.basename(place)

/** Null when the text is not a whole build. */
export function buildIn(xml: string, { place, of }: FollowedFile): ReadBuild | null {
  try {
    // The same import going on, so whatever was tied to it still is.
    const build = parsePob2Xml(xml, { kind: 'file', importedAt: of, fileName: nameOf(place) })
    return { xml, build, content: contentKey(xml) }
  } catch {
    return null
  }
}

type HereNow = { readonly build: Poe2Build; readonly xml: string }
type SwapsBehind = (xml: string) => Promise<readonly KeptSwap[]>
type Around = { readonly store: OriginalStore; readonly behind: SwapsBehind }

/** What a reading of the file means for the build on the screen. `as-before`: the build came from
 *  this content. `refused`: the person already kept the build here instead of it. */
export async function newsIn(
  read: ReadBuild,
  { place, seen, refused, refusedFor, base, undone }: FollowedFile,
  current: HereNow,
  { store, behind: swapsBehind }: Around
): Promise<PendingBuild | 'already-here' | 'as-before' | 'refused'> {
  const { content, build, xml } = read
  if (content === seen) {
    return 'as-before'
  }
  const behind = await swapsBehind(current.xml)
  const ids = new Set(behind.map(({ id }) => id))
  if (content === refused && refusedFor.every((id) => ids.has(id))) {
    return 'refused'
  }
  const here = contentKey(current.xml)
  const isLost = behind.length === 0 && here !== base
  if (
    content === here ||
    // The person did in Path of Building what they had accepted here: the way back stays.
    ((behind.length > 0 || isLost) &&
      isSameBuild(build, current.build) &&
      skillUses(xml) === skillUses(current.xml))
  ) {
    return 'already-here'
  }
  if ((await whichBuild(store, read, place, current.build)).is !== 'here') {
    // It comes beside, so nothing of the one here is given up for it.
    const news = { id: randomUUID(), ask: null, missing: [], isBack: false, isOther: true }
    return { ...read, over: current.xml, news }
  }
  const missing = missingSwaps(behind, current.build, build)
  const ask =
    missing.length > 0 ? 'swaps' : isLost ? 'unknown' : content === refused ? 'undone' : null
  // It grew, or it is another one: they are asked anyway, so the one here stays whole too.
  const isOther = ask !== null && closeness(current.build, build) < FAR
  const isBack = ask === null && bringsBack(undone, current.build, build)
  return {
    ...read,
    over: current.xml,
    news: { id: randomUUID(), ask, missing, isBack, isOther }
  }
}

/** The file from now on, when the build here became `now` by undoing swaps; null when it did not. */
export async function afterUndoing(
  followed: FollowedFile,
  was: HereNow,
  now: HereNow,
  swapsBehind: SwapsBehind
): Promise<FollowedFile | null> {
  const behind = await swapsBehind(was.xml)
  const last = behind.findIndex(({ before }) => before === fingerprintXml(now.xml))
  if (last === -1) {
    return null
  }
  const undone = behind.slice(0, last + 1).flatMap(({ id, earlier }, at) => {
    const withIt = at === 0 ? was.build : behind[at - 1]?.earlier?.build
    return earlier && withIt ? [undoneSwap(id, earlier.build, withIt)] : []
  })
  const isBare = last === behind.length - 1
  return {
    ...followed,
    undone: [...undone, ...followed.undone].slice(0, MOST_UNDONE),
    base: isBare ? contentKey(now.xml) : followed.base
  }
}
