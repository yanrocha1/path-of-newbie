import { fitOf, mayBe, type LevelLine, type PointLine, type Thread } from './character-thread'
import type { PassivePoints } from './passive-points'

type Beside = {
  readonly owner: string | null
  /** Who reached a level since the last point. */
  readonly reached: readonly LevelLine[]
  /** Those who already have points of their own. */
  readonly known: ReadonlySet<string | null>
  /** Since the game was opened, it told that this character is the one being played. */
  readonly isVouched: boolean
}

/** Whether the point goes with the character by itself, and not only because some of theirs are not told. */
const isNear = (thread: Thread, { point }: PointLine): boolean =>
  thread.taken.has(point.id) || [...point.near].some((id) => thread.taken.has(id))

/** Those the log never showed who reached a level right before a point that may well be theirs, and not
 *  of the character there was: a friend, or another character of the person. Only they can tell. */
export function strangersBeside(
  thread: Thread,
  line: PointLine,
  { owner, reached, known, isVouched }: Beside,
  points: PassivePoints
): LevelLine[] {
  const isOwn = ({ who }: LevelLine): boolean =>
    owner === null ? thread.votes.has(who) : who === owner
  const hasNoOne = owner === null && thread.votes.size === 0
  if (!line.taken || reached.some(isOwn) || (hasNoOne && isVouched)) {
    return []
  }
  const isTheirs =
    fitOf(thread, line, points) === 'yes' && (!thread.isPartial || isNear(thread, line))
  return reached.filter(
    (one) =>
      !known.has(one.who) &&
      (!isTheirs || (!isVouched && (thread.isPartial || mayBe(thread, one, points))))
  )
}
