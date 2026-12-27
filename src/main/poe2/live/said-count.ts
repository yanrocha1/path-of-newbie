import { countSets } from '../../../shared/poe2/live/weapon-sets'
import type { PassivePoints } from './passive-points'
import type { RebuiltCharacter } from './rebuilt'

/** More than any character can have. */
export const MOST_TREE_POINTS = 300

/** Where the number waits when it is said before the game told of any character. */
export const WAITING = ''

/** How many tree points the person said a character has, and when. */
export type SaidCount = {
  readonly at: string
  readonly points: number
  /** What the log told until then: how many points, after how many changes of them. */
  readonly read: number
  readonly moves: number
  /** The points the person had marked by then, and whether as taken: the game may tell of them later. */
  readonly marked?: Readonly<Record<string, boolean>>
}

export const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MOST_TREE_POINTS

export function isSaidCount(raw: unknown): raw is SaidCount {
  const { at, points, read, moves, marked } = (raw ?? {}) as Record<string, unknown>
  return (
    typeof at === 'string' &&
    isCount(points) &&
    Number.isInteger(read) &&
    Number.isInteger(moves) &&
    (marked === undefined || (typeof marked === 'object' && marked !== null))
  )
}

type Counts = Readonly<Record<string, SaidCount>>

/** Gives the number that waits to the character it was said of: one whose first points the log does not
 *  tell. Whoever the log tells from the first point needs no number. Null when nothing waits. */
function withWaiting(
  counts: Counts,
  { key, missing }: Pick<RebuiltCharacter, 'key' | 'missing'>
): Counts | null {
  const { [WAITING]: waiting, ...others } = counts
  if (!waiting) {
    return null
  }
  return missing === 'beginning' ? { [key]: waiting, ...others } : others
}

type Told = Pick<RebuiltCharacter, 'taken' | 'moves'>

/** Without the ascendancy's, which the game counts apart, nor what the campaign gives. */
export const treePointsOf = (
  { taken }: Pick<RebuiltCharacter, 'taken'>,
  points: PassivePoints
): number => {
  const spent = taken.filter((id) => {
    const point = points.byId.get(id)
    return !point?.ascendancy && !point?.isReward
  })
  const { setOf } = points
  return setOf ? countSets(new Map(spent.map((id) => [id, setOf(id)]))).points : spent.length
}

/** By how much the number changed since the person said it. A point they had marked by then is already
 *  in it, so of those only what became different counts, whenever the game wrote it. */
function changedSince({ taken, moves }: Told, said: SaidCount, points: PassivePoints): number {
  const { marked = {} } = said
  const since = moves.slice(said.moves)
  const has = new Set(taken)
  const told = new Set(since.map(({ id }) => id))
  if (points.setOf) {
    // One more in a set may cost nothing, so what they had then is counted anew.
    const then = new Set(taken)
    const put = (id: number, was: boolean): unknown => (was ? then.add(id) : then.delete(id))
    for (const { at, id, by } of since.toReversed()) {
      if (by !== 0 && at > said.at && marked[id] === undefined) {
        put(id, by < 0)
      }
    }
    for (const [id, was] of Object.entries(marked)) {
      if (told.has(Number(id))) {
        put(Number(id), was)
      }
    }
    return treePointsOf({ taken }, points) - treePointsOf({ taken: [...then] }, points)
  }
  const ofMarked = Object.entries(marked)
    .map(([id, was]) => ({ id: Number(id), was }))
    .filter(({ id }) => told.has(id) && treePointsOf({ taken: [id] }, points) > 0)
    .reduce((sum, { id, was }) => sum + Number(has.has(id)) - Number(was), 0)
  return since
    .filter(({ at, id }) => at > said.at && marked[id] === undefined)
    .reduce((sum, { by }) => sum + by, ofMarked)
}

/** The person's number and, on top of it, each point the game wrote down after they said it. It never
 *  takes a point the log told away: it is a number beside them. Lines from before, read only now, are
 *  already in what the person said; once they alone explain it, the log's own number is enough. */
export function countNow(
  character: Told & Partial<Pick<RebuiltCharacter, 'missing'>>,
  said: SaidCount | undefined,
  points: PassivePoints
): number | null {
  if (!said) {
    return null
  }
  const since = changedSince(character, said, points)
  const read = treePointsOf(character, points)
  const before = read - since
  const isExplained = before !== said.read && before >= said.points
  const count = Math.max(0, said.points + since)
  // The same number corrects nothing, unless the ones read are only supposed.
  const isSame = count === read && character.missing !== 'beginning'
  return isExplained || isSame ? null : count
}

/** With what the person just said of the character shown, or null to go by the log alone again. */
export function withSaid(
  counts: Counts,
  character: RebuiltCharacter | undefined,
  points: PassivePoints,
  count: number | null,
  at: string
): Counts {
  const place = character?.key ?? WAITING
  const { [place]: _before, ...others } = counts
  const read = character ? treePointsOf(character, points) : 0
  const { taken = [], dropped = [] } = character?.marked ?? {}
  const marked = Object.fromEntries([
    ...taken.map((id) => [id, true]),
    ...dropped.map((id) => [id, false])
  ])
  const said = {
    at,
    points: count ?? 0,
    read,
    moves: character?.moves.length ?? 0,
    ...(character?.marked && { marked })
  }
  return count === null ? others : { ...others, [place]: said }
}

/** With the clock put back, nothing would be later than a number said before that. */
function notFromLater(counts: Counts, now: string): Counts | null {
  return Object.values(counts).some(({ at }) => at > now)
    ? Object.fromEntries(
        Object.entries(counts).map(([key, one]) => [key, one.at > now ? { ...one, at: now } : one])
      )
    : null
}

/** The numbers as they are to be kept from now on, or null when they are right as they are. */
export function settled(
  counts: Counts,
  shown: RebuiltCharacter | undefined,
  now: string
): Counts | null {
  const given = shown ? withWaiting(counts, shown) : null
  return notFromLater(given ?? counts, now) ?? given
}
