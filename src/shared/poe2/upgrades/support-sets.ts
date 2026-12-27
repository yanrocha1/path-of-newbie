import type { Poe2SupportSwapParams, Poe2SupportValues } from '../engine/upgrade-values'
import type { SearchGoal } from '../trade/item-search'
import { losesNothing, worthOf } from './gain'

const MOST_OPTIONS = 9

/** The places of one skill that may change, and what may go in them. */
export type SupportPool = {
  readonly group: number
  readonly places: readonly number[]
  readonly gemIds: readonly string[]
}

/** The changes of one skill, each one in its own place. */
export type SupportSet = readonly Poe2SupportSwapParams[]

export type SupportPoolOptions = {
  readonly goal: SearchGoal
  readonly lineage: boolean
  /** The person has one more socket open in this skill. */
  readonly openSocket: boolean
}

/** Supports that give most by themselves. Half of the places are kept for the ones that lose
 *  nothing, since what the others ask for may never be paid by the rest of the build. */
export function supportPool(
  values: Poe2SupportValues,
  { goal, lineage, openSocket }: SupportPoolOptions
): SupportPool {
  const seen = values.worn.filter((support) => support.seen).map(({ index }) => index)
  const places = openSocket && values.freeIndex !== null ? [...seen, values.freeIndex] : seen
  const ranked = values.supports
    .filter((support) => support.fullyRead && (lineage || !support.lineage))
    .flatMap(({ gemId, swaps }) => {
      const usable = swaps.filter(({ index }) => places.includes(index))
      const best = (some: typeof usable): number =>
        Math.max(-Infinity, ...some.map(({ gain }) => worthOf(gain, goal, values.minion)))
      return usable.length > 0
        ? [{ gemId, any: best(usable), safe: best(usable.filter(losesNothing)) }]
        : []
    })
  const safe = ranked
    .filter((one) => one.safe > 0)
    .toSorted((a, b) => b.safe - a.safe)
    .slice(0, Math.ceil(MOST_OPTIONS / 2))
  const others = ranked
    .filter((one) => one.any > 0 && !safe.includes(one))
    .toSorted((a, b) => b.any - a.any)
    .slice(0, MOST_OPTIONS - safe.length)
  return { group: values.group, places, gemIds: [...safe, ...others].map(({ gemId }) => gemId) }
}

const withSwap = (set: SupportSet, swap: Poe2SupportSwapParams): SupportSet => [
  ...set.filter(({ index }) => index !== swap.index),
  swap
]

const twice = (set: SupportSet): boolean => new Set(set.map(({ gemId }) => gemId)).size < set.length

/** Every set one change away, going back to today's support included. */
export function setsNear({ group, places, gemIds }: SupportPool, set: SupportSet): SupportSet[] {
  const taken = new Set(set.map(({ gemId }) => gemId))
  return places.flatMap((index) => [
    ...(set.some((swap) => swap.index === index)
      ? [set.filter((swap) => swap.index !== index)]
      : []),
    ...gemIds
      .filter((gemId) => !taken.has(gemId))
      .map((gemId) => withSwap(set, { group, index, gemId }))
  ])
}

/** Every set two changes away: two supports may be worth it only together. */
export function setsWithPairs(
  { group, places, gemIds }: SupportPool,
  set: SupportSet
): SupportSet[] {
  return places
    .flatMap((first, at) =>
      places.slice(at + 1).flatMap((second) =>
        gemIds.flatMap((one, place) =>
          gemIds.slice(place + 1).map((other) =>
            withSwap(withSwap(set, { group, index: first, gemId: one }), {
              group,
              index: second,
              gemId: other
            })
          )
        )
      )
    )
    .filter((pair) => !twice(pair))
}
