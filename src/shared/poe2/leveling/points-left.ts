import { actOf } from './act-levels'
import type { ActPoints } from './guide-acts'
import { isChanged } from './change-left'
import { costIn } from './guide-points'

export type PointsLeft = Pick<ActPoints, 'take' | 'back' | 'moves'> & {
  /** The game shows all of it done. */
  readonly isSeen: boolean
  /** It is of a tree the guide already left for another: nobody has to do it any more. */
  readonly isPast: boolean
}

/** What is still to do of each step of the tree, by the points the game shows and in the order of the
 *  guide: none asks again for what the person has, nor for what one before it already asks. */
export function pointsLeft(
  all: readonly ActPoints[],
  { taken, level }: { readonly taken: ReadonlySet<number> | null; readonly level: number | null }
): ReadonlyMap<ActPoints, PointsLeft> {
  if (taken === null) {
    return new Map()
  }
  const isTurn = ({ turn }: ActPoints): boolean => turn !== undefined
  /** The person is in the tree this one begins, or should be by their level. */
  const now = all.findLastIndex(
    (one) =>
      isTurn(one) &&
      (isChanged(one.turn, taken) || (level !== null && (one.level ?? Infinity) <= level))
  )
  const held = new Set(taken)
  const left = new Map<ActPoints, PointsLeft>()
  const before = new Set<number>()
  let asked = 0
  let isAhead = false
  all.forEach((one, at) => {
    const { asks, turn } = one
    if (!asks) {
      return
    }
    if (turn && at > now) {
      isAhead = true
    }
    if (turn) {
      asked = 0
    }
    const { tree, upTo } = asks
    const missing = Math.max(
      0,
      upTo -
        costIn(
          tree,
          [...held].filter((id) => tree.has.has(id))
        ) -
        asked
    )
    // What is late goes into the step of now: two would ask for one thing in two places.
    const after = all[at + 1]
    const isLate =
      !isAhead &&
      level !== null &&
      after?.asks?.tree === tree &&
      ((after.level ?? 0) <= level || actOf(one.level ?? 0) < actOf(level))
    // After a change still to come, what both trees share is asked for before it.
    const take = isAhead ? Math.min(one.take, missing) : isLate ? 0 : missing
    asked += take
    // By then they will have all that the change gives back.
    const isDue = turn !== undefined && !isAhead
    const extra = [...before].filter((id) => held.has(id) && !tree.has.has(id))
    const old = all.findLast((other, place) => place < at && other.asks?.tree !== tree)?.asks?.tree
    const back = isDue ? costIn(old ?? tree, extra) : one.back
    const moves = isDue ? turn.moved.filter((id) => held.has(id)).length : (one.moves ?? 0)
    const isDone = missing + back === 0
    // The game never tells in which set a point is: with the new ones in, these are too.
    const areMoved = isDone && turn !== undefined && turn.came.some((id) => held.has(id))
    left.set(one, {
      take,
      back,
      moves: areMoved ? 0 : moves,
      isSeen: isDone && (moves === 0 || areMoved),
      isPast: at < now || (isLate && back + moves === 0)
    })
    tree.has.forEach((id) => before.add(id))
  })
  return left
}
