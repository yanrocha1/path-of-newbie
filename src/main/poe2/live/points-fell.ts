import type { PointMove } from './character-thread'
import type { LevelAt } from './entered-at'

/** When they last had more points spent beyond their levels than now: points given back, or a level whose
 *  point waits. Given back and spent again says nothing. Undefined when it never happened. */
export function pointsFell(
  moves: readonly PointMove[],
  levels: readonly LevelAt[]
): string | undefined {
  // At the same second the level comes first: it gave the point.
  const changes = [
    ...levels.map(({ at, level }, one) => ({ at, by: (levels[one - 1]?.level ?? level) - level })),
    ...moves
  ].toSorted((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  let above = 0
  return changes.findLast(({ by }) => (above -= by) > 0)?.at
}
