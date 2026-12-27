import { baseClassOf } from '../../../shared/poe2/live/game-class-names'
import type { ClassNameId } from '../../../shared/poe2/class-names'
import type { PassivePoint, PassivePoints } from './passive-points'

export type LevelLine = {
  readonly who: string
  readonly className: ClassNameId
  readonly level: number
}

/** The last level somebody reached, and the first the log tells of. */
export type Known = LevelLine & { readonly at: string; readonly first: number }

/** Levels only go up: a lower one, or another class, is a new character with the name of a deleted one.
 *  The same one twice may be two games writing in one log, unless one was opened in between. */
export function isBegunAgain(
  line: LevelLine,
  before: Known | undefined,
  opened: string | null
): boolean {
  return (
    before !== undefined &&
    (line.level < before.level ||
      (line.level === before.level && (opened ?? '') > before.at) ||
      baseClassOf(line.className) !== baseClassOf(before.className))
  )
}

/** The points of one character, followed line by line. */
export type Thread = {
  /** When its first point was taken and which: the same each time the log is read. */
  readonly key: string
  /** Where its class begins, or null when the log was cut before saying it. */
  readonly start: number | null
  readonly taken: Set<number>
  /** Given back without the app knowing they had been taken. */
  readonly gone: Set<number>
  /** Told twice: with two sets of weapons the log may tell a point once for each, and never which. */
  readonly twice: Set<number>
  /** The log does not tell this character from its first point. */
  isPartial: boolean
  /** Some lines may be of another character, and nothing told whose they were. */
  isUnsure: boolean
  /** Once it had every point its level gives, so none was taken before the log began. */
  isWhole: boolean
  /** Where it stood when the log skipped a level: what was taken meanwhile it does not tell. Null once
   *  as many points came as levels were gained. */
  leap: { readonly level: number; readonly size: number } | null
  /** Who had reached a level right before each point was taken. */
  readonly votes: Map<string, number>
  /** Every line, and by how much it changed the number of points. The ascendancy's are counted apart. */
  readonly moves: PointMove[]
  /** The point of its last line. */
  last: number | null
  at: string
}

export type PointMove = {
  readonly at: string
  readonly id: number
  readonly taken: boolean
  readonly by: 1 | -1 | 0
}

export type PointLine = {
  readonly at: string
  readonly taken: boolean
  readonly point: PassivePoint
}

export function newThread(key: string, start: number | null, at: string): Thread {
  return {
    key,
    start,
    taken: new Set(),
    gone: new Set(),
    twice: new Set(),
    isPartial: start === null,
    isUnsure: false,
    isWhole: false,
    leap: null,
    votes: new Map(),
    moves: [],
    last: null,
    at
  }
}

export const latestOf = (threads: readonly Thread[]): Thread | null =>
  [...threads].sort((a, b) => b.at.localeCompare(a.at))[0] ?? null

/** Somebody the log does not tell from the beginning, first heard of with this point. */
export const unknownFrom = ({ at, point }: PointLine): Thread =>
  newThread(`${at}/${point.id}`, null, at)

export function copyOf(thread: Thread): Thread {
  return {
    ...thread,
    taken: new Set(thread.taken),
    gone: new Set(thread.gone),
    twice: new Set(thread.twice),
    votes: new Map(thread.votes),
    moves: [...thread.moves]
  }
}

/** How a line goes with what the character has: `yes`, `odd` when only something rare allows it (a
 *  jewel that lets points be taken apart from the rest), `no` when it is of another character. */
export type Fit = 'yes' | 'odd' | 'no'

function ascendancyFit(thread: Thread, point: PassivePoint, points: PassivePoints): Fit {
  const { ascendancy } = point
  if (!ascendancy) {
    return 'no'
  }
  const isOfClass =
    thread.start === null || points.startOf.get(baseClassOf(ascendancy)) === thread.start
  const hasAnother = [...thread.taken].some((id) => {
    const own = points.byId.get(id)?.ascendancy
    return own !== null && own !== undefined && own !== ascendancy
  })
  return isOfClass && !hasAnother ? 'yes' : 'no'
}

export function fitOf(thread: Thread, { point, taken }: PointLine, points: PassivePoints): Fit {
  const has = thread.taken.has(point.id)
  if (!taken) {
    // Changing which attribute a point gives, the game may write twice that it was given back.
    const isAgain = point.isAttribute && thread.last === point.id
    return has || isAgain || (thread.isPartial && !thread.gone.has(point.id)) ? 'yes' : 'no'
  }
  if (has) {
    return point.isAttribute ? 'yes' : 'no'
  }
  if (point.ascendancy) {
    return ascendancyFit(thread, point, points)
  }
  const isNext =
    thread.isPartial || [...point.near].some((id) => id === thread.start || thread.taken.has(id))
  return isNext ? 'yes' : 'odd'
}

/** Whether a line that does not go with this character may still be theirs, when it goes with no other:
 *  a point told twice, a change of ascendancy, or one given back whose taking was not told. */
export function mayStillBe(
  thread: Thread,
  { point, taken }: PointLine,
  points: PassivePoints
): boolean {
  if (!taken || !point.ascendancy) {
    return !taken || thread.taken.has(point.id)
  }
  return (
    thread.taken.has(point.id) ||
    thread.start === null ||
    points.startOf.get(baseClassOf(point.ascendancy)) === thread.start
  )
}

export function follow(
  thread: Thread,
  { point, taken, at }: PointLine,
  points: PassivePoints
): void {
  const had = thread.taken.has(point.id)
  if (!taken && thread.twice.delete(point.id)) {
    // Maybe still there for the other set: which of them it left, the log does not say.
    thread.isUnsure = true
    thread.at = at
    thread.moves.push({ at, id: point.id, taken, by: 0 })
    return
  }
  if (taken && had && !point.isAttribute) {
    thread.twice.add(point.id)
  }
  const isAgain = point.isAttribute && thread.last === point.id
  if (!taken && !had && !isAgain && !thread.isPartial) {
    // Nobody saw it taken, so some lines are missing.
    thread.isUnsure = true
  }
  if (taken && point.ascendancy) {
    // Nobody has two: to begin another, every point of the first was given back.
    for (const id of thread.taken) {
      const own = points.byId.get(id)?.ascendancy
      if (own && own !== point.ascendancy) {
        thread.taken.delete(id)
      }
    }
  }
  const wasGone = thread.gone.has(point.id)
  if (taken) {
    thread.taken.add(point.id)
    thread.gone.delete(point.id)
  } else if (!thread.taken.delete(point.id) && thread.isPartial) {
    thread.gone.add(point.id)
  }
  // An attribute point taken again, or given back twice, is still one point.
  const isMove = !point.ascendancy && (taken ? !had : had || (thread.isPartial && !wasGone))
  thread.moves.push({ at, id: point.id, taken, by: !isMove ? 0 : taken ? 1 : -1 })
  thread.last = point.id
  thread.at = at
}

/** Whether somebody of this class may be this character. */
export function mayBe(thread: Thread, line: LevelLine, points: PassivePoints): boolean {
  if (thread.start !== null && points.startOf.get(baseClassOf(line.className)) !== thread.start) {
    return false
  }
  const own = [...thread.taken]
    .map((id) => points.byId.get(id)?.ascendancy)
    .find((id) => id !== null && id !== undefined)
  return !own || line.className === own || baseClassOf(own) === line.className
}

/** Whose the point just taken may be, of those who reached a level since the one before. With nobody
 *  known yet, a friend who levels up beside the person counts as much as they do: only one of the two
 *  is the character, and coming last does not tell which. */
export function vote(
  thread: Thread,
  owner: string | null,
  reached: readonly LevelLine[],
  points: PassivePoints
): void {
  const could = reached.filter((line) => mayBe(thread, line, points))
  const isOwn = could.some(({ who }) => who === owner)
  for (const who of new Set(could.map((line) => (isOwn && owner) || line.who))) {
    thread.votes.set(who, (thread.votes.get(who) ?? 0) + 1)
  }
}

const SURE_VOTES = 3
const FEW = 4

/** Whose points these are, or null while more than one could be. */
export function ownerOf(thread: Thread): string | null {
  const [first, second] = [...thread.votes].sort((a, b) => b[1] - a[1])
  if (!first) {
    return null
  }
  const [who, votes] = first
  const isSure = second
    ? votes >= SURE_VOTES && second[1] * FEW <= votes
    : votes >= (thread.isPartial ? 2 : 1)
  return isSure ? who : null
}

/** Points may be kept for a while before the first is spent. */
const NEW_CHARACTER_LEVEL = 10

/** A character that begins with this point. Likely when somebody new, of a class that begins there, is
 *  in one of the first levels, and told when they had just reached it. */
export type Beginning = {
  readonly thread: Thread
  readonly isLikely: boolean
  readonly isTold: boolean
}

export function beginningWith(
  line: PointLine,
  /** Those whose points were never seen. */
  somebodyNew: readonly LevelLine[],
  last: LevelLine | null,
  points: PassivePoints
): Beginning | null {
  const start = [...points.startOf.values()].find((id) => line.point.near.has(id))
  if (!line.taken || start === undefined) {
    return null
  }
  const likely = somebodyNew.filter(
    ({ level, className }) =>
      level <= NEW_CHARACTER_LEVEL && points.startOf.get(baseClassOf(className)) === start
  )
  return {
    thread: newThread(`${line.at}/${line.point.id}`, start, line.at),
    isLikely: likely.length > 0,
    isTold: likely.some(({ who }) => who === last?.who)
  }
}

/** From one character to another without the game being opened: the last points before the change was
 *  seen may already be of the next one. */
export function doubtChange(
  before: Thread,
  next: readonly Thread[],
  loose: readonly PointLine[],
  points: PassivePoints
): void {
  for (const thread of next) {
    if (thread.key !== before.key && loose.some((line) => fitOf(thread, line, points) === 'yes')) {
      before.isUnsure = true
      thread.isUnsure = true
    }
  }
}
