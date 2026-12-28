import type { EnteredAt } from '../../../shared/poe2/live/entered-at'
import type { PointMove } from './character-thread'
import type { PassivePoints } from './passive-points'

export type LevelAt = { readonly at: string; readonly level: number }

/** The level of the person when each point they have went in. One told twice went in the first time, and
 *  an attribute point given back and taken in a row only changed its attribute. */
export function enteredAt(
  moves: readonly PointMove[],
  levels: readonly LevelAt[],
  points: PassivePoints
): EnteredAt {
  const [first] = levels
  if (!first) {
    return {}
  }
  const levelOf = (at: string): number =>
    levels.findLast((one) => one.at <= at)?.level ?? Math.max(1, first.level - 1)
  const held = new Map<number, number>()
  /** Told twice and given back once: it may be there still for the other set, until it goes in again. */
  const half = new Set<number>()
  let last: { readonly id: number; readonly level: number } | null = null
  for (const { at, id, taken, by } of moves) {
    const level = held.get(id)
    if (!taken) {
      last = level === undefined ? last : { id, level }
      if (by === 0) {
        half.add(id)
      } else {
        held.delete(id)
      }
    } else {
      const isSame = last?.id === id && points.byId.get(id)?.isAttribute === true
      const kept = last && isSame ? last.level : half.has(id) ? undefined : level
      held.set(id, kept ?? levelOf(at))
      half.delete(id)
      last = null
    }
  }
  return Object.fromEntries(held)
}
