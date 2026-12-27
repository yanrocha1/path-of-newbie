import type { SearchGoal } from '../trade/item-search'
import { FloorSums, type FloorModel } from './floor-sums'

/** One thing that can go in a place, and what it alone adds to the empty one. */
export type SocketOption = {
  readonly delta: Readonly<Record<string, number>>
  /** Options with the same key share one limit across the build. */
  readonly limitKey: string | null
  readonly limit: number
  /** What changing to it takes, on the same scale as the gains. */
  readonly cost: number
}

export type SocketPlace = {
  readonly options: readonly number[]
  /** The option there today; null when empty. */
  readonly now: number | null
}

/** The option chosen for each place, null to leave it empty. */
export type SocketSet = readonly (number | null)[]

type Scored = { readonly set: SocketSet; readonly score: number }

/** The best ways to fill every place, from the one in use: one change at a time, then two, since one
 *  may pay for what the other takes away. */
export function socketSets(
  model: FloorModel,
  options: readonly SocketOption[],
  places: readonly SocketPlace[],
  choice: {
    readonly goal: SearchGoal
    readonly keep: number
    readonly margins: Readonly<Record<string, number>>
    /** How much of each limit is taken by places that cannot change. */
    readonly used: Readonly<Record<string, number>>
  }
): readonly SocketSet[] {
  const deltas = options.map(({ delta }) => delta)
  const sums = new FloorSums(model, deltas, choice.goal, choice.margins)
  const today: SocketSet = places.map(({ now }) => now)
  const countsToday = countLimits(options, today, choice.used)
  const seen = new Map<string, Scored>()

  const allowed = (set: SocketSet): boolean =>
    Object.entries(countLimits(options, set, choice.used)).every(([key, count]) => {
      const { limit } = options.find(({ limitKey }) => limitKey === key) ?? { limit: Infinity }
      return count <= Math.max(limit, countsToday[key] ?? 0)
    })
  const score = (set: SocketSet): number => {
    const total = new Float64Array(sums.count)
    let cost = 0
    set.forEach((at, place) => {
      if (at !== null) {
        sums.add(total, sums.sums[at], 1)
        cost += at === places[place].now ? 0 : options[at].cost
      }
    })
    return sums.score(total) - cost
  }
  const look = (set: SocketSet): Scored => {
    const key = set.join()
    const found = seen.get(key) ?? { set, score: allowed(set) ? score(set) : -Infinity }
    seen.set(key, found)
    return found
  }
  const changes = places.flatMap(({ options: fits }, place) => fits.map((at) => ({ place, at })))
  const changed = (set: SocketSet, { place, at }: (typeof changes)[number]): SocketSet =>
    set.map((one, index) => (index === place ? at : one))

  const climb = (from: Scored, near: (set: SocketSet) => Iterable<SocketSet>): Scored => {
    let best = from
    for (;;) {
      const start = best
      for (const set of near(start.set)) {
        const one = look(set)
        best = one.score > best.score + 1e-9 ? one : best
      }
      if (best === start) {
        return best
      }
    }
  }
  const oneAway = (set: SocketSet): SocketSet[] => changes.map((change) => changed(set, change))
  function* twoAway(set: SocketSet): Generator<SocketSet> {
    for (const [at, first] of changes.entries()) {
      const half = changed(set, first)
      for (const second of changes.slice(at + 1)) {
        if (second.place !== first.place) {
          yield changed(half, second)
        }
      }
    }
  }
  climb(climb(look(today), oneAway), twoAway)
  return [...seen.values()]
    .filter((one) => Number.isFinite(one.score))
    .toSorted((a, b) => b.score - a.score)
    .slice(0, choice.keep)
    .map(({ set }) => set)
}

function countLimits(
  options: readonly SocketOption[],
  set: SocketSet,
  used: Readonly<Record<string, number>>
): Record<string, number> {
  const counts = { ...used }
  for (const at of set) {
    const key = at === null ? null : options[at].limitKey
    if (key !== null) {
      counts[key] = (counts[key] ?? 0) + 1
    }
  }
  return counts
}
