import { treeFor, type Poe2CompactTree } from '../../../shared/poe2/tree'
import { withMarked, type LiveState } from '../../../shared/poe2/live'
import type { NextPoint } from '../../../shared/poe2/live/next-point'
import { takenAsSaid } from '../../../shared/poe2/live/said-points'
import { goalOf, pointsHeld } from '../../../shared/poe2/live/way-ahead'
import type { Played } from './played'

export type PointToTake = {
  readonly taken: ReadonlySet<number>
  /** Null when all are spent, or when nobody can tell. */
  readonly next: Pick<NextPoint, 'point' | 'to'> | null
}

/** The next point the Tree tab shows, and only while the person surely has one to spend: what they get
 *  from the campaign is over the one of each level, so it never counts here. */
export function pointToTake(
  now: LiveState,
  { kept, saved }: Pick<Played, 'kept' | 'saved'>,
  whole: Poe2CompactTree | null
): PointToTake | null {
  const state = withMarked(now, kept)
  const { character, className } = state
  if (!character?.taken || !saved || !whole) {
    return null
  }
  const { level, taken, marked } = character
  const tree = treeFor(whole, className)
  const who = { ...character, taken, className, dropped: marked?.dropped }
  const counted = takenAsSaid(saved.build, tree, who)
  const { spent, inAscendancy } = pointsHeld(tree, { taken: counted, className })
  const isSure = state.missing === null && level !== null && spent.size - inAscendancy < level - 1
  const next =
    isSure || state.levelNews?.point
      ? (goalOf(saved.build, tree, { ...who, taken: counted })?.next ?? null)
      : null
  return { taken: new Set(taken), next: next && { point: next.point, to: next.to } }
}
