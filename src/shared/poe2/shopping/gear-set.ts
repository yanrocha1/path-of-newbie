import { NEEDS, RESISTANCES, type Lack, type Need, type Tally } from './shopping-balance'
import type { ShopPlace } from './shop-places'

/** One item for sale, as far as the count goes. */
export type SetOffer = {
  readonly id: string
  readonly place: ShopPlace
  readonly gives: Tally
  /** Attributes it asks for: the highest of all counts, never the sum. */
  readonly asks: Tally
  readonly cost: number
  /** From 0 to 1, beside the others of its place. */
  readonly strength: number
}

export type SetProblem = {
  readonly places: readonly ShopPlace[]
  readonly offers: readonly SetOffer[]
  /** The character without anything in those places, with what is already bought on. */
  readonly has: Tally
  readonly asks: Tally
  /** How far over the goal each elemental resistance has to end. */
  readonly slack: number
  readonly budget: number
}

export type GearSet = {
  readonly chosen: readonly SetOffer[]
  /** How many others would do in the place of each, with the rest as it is. */
  readonly spares: ReadonlyMap<ShopPlace, number>
  readonly cost: number
}

export const USUAL_SLACK = 5
/** The chosen one and these: with fewer, one sale could undo what was already paid. */
export const LEAST_SPARES = 2
const MOST_COMBINATIONS = 100_000
const MOST_SETS = 3
/** What one more substitute of the scarcest piece is worth beside its strength, and up to how many. */
const SPARE_WORTH = 0.08
const ENOUGH_SPARES = 5
const EASY: readonly ShopPlace[] = ['Ring 1', 'Ring 2', 'Belt']

const isResistance = (need: Need): boolean => RESISTANCES.some((one) => one === need)
const askedOf = ({ asks, slack }: SetProblem, need: Need): number =>
  asks[need] + (isResistance(need) ? slack : 0)
const sum = (all: readonly number[]): number => all.reduce((total, one) => total + one, 0)
const costOf = (chosen: readonly SetOffer[]): number => sum(chosen.map(({ cost }) => cost))

/** What these leave missing, the worst first. */
export const missingWith = (problem: SetProblem, chosen: readonly SetOffer[]): readonly Lack[] =>
  NEEDS.flatMap((need) => {
    const asked = Math.max(askedOf(problem, need), ...chosen.map(({ asks }) => asks[need]))
    const by = asked - problem.has[need] - sum(chosen.map(({ gives }) => gives[need]))
    return by > 0 ? [{ need, by }] : []
  }).toSorted((a, b) => b.by - a.by)

function closes(problem: SetProblem, chosen: readonly SetOffer[]): boolean {
  if (costOf(chosen) > problem.budget + 1e-6) {
    return false
  }
  for (const need of NEEDS) {
    let [has, asked] = [problem.has[need], askedOf(problem, need)]
    for (const { gives, asks } of chosen) {
      has += gives[need]
      asked = Math.max(asked, asks[need])
    }
    if (has < asked) {
      return false
    }
  }
  return true
}

/** The same item may have been found for both rings, and it is only one. */
const isAmong = (chosen: readonly SetOffer[], { id }: SetOffer): boolean =>
  chosen.some((one) => one.id === id)

export const sparesAt = (
  problem: SetProblem,
  chosen: readonly SetOffer[],
  place: ShopPlace
): number => {
  const rest = chosen.filter((one) => one.place !== place)
  return problem.offers.filter(
    (one) => one.place === place && !isAmong(chosen, one) && closes(problem, [...rest, one])
  ).length
}

/** A few of one place that differ: the strongest, the cheapest, and what brings most resistance. */
function varied(offers: readonly SetOffer[], most: number): readonly SetOffer[] {
  if (offers.length <= most) {
    return offers
  }
  const resists = ({ gives }: SetOffer): number => sum(RESISTANCES.map((one) => gives[one]))
  const ranks = [
    offers.toSorted((a, b) => b.strength - a.strength),
    offers.toSorted((a, b) => a.cost - b.cost),
    offers.toSorted((a, b) => resists(b) - resists(a))
  ]
  const taken = new Set<SetOffer>()
  for (let at = 0; taken.size < most; at += 1) {
    taken.add(ranks[at % ranks.length]![Math.floor(at / ranks.length)]!)
  }
  return [...taken]
}

/** Every combination that closes, one offer for each place. */
function closing(problem: SetProblem): readonly (readonly SetOffer[])[] {
  const { places, offers, budget } = problem
  const most = Math.max(1, Math.floor(MOST_COMBINATIONS ** (1 / Math.max(1, places.length))))
  const levels = places
    .map((place) =>
      varied(
        offers.filter((one) => one.place === place),
        most
      )
    )
    .toSorted((a, b) => a.length - b.length)
  if (levels.some((level) => level.length === 0)) {
    return []
  }
  // The best that the places from here on could still bring, and the least they could cost.
  const reach = levels.map((_, from) => ({
    gives: NEEDS.map((need) =>
      sum(levels.slice(from).map((level) => Math.max(...level.map(({ gives }) => gives[need]))))
    ),
    cost: sum(levels.slice(from).map((level) => Math.min(...level.map(({ cost }) => cost))))
  }))
  const found: (readonly SetOffer[])[] = []
  const go = (chosen: readonly SetOffer[], has: readonly number[], cost: number): void => {
    const next = reach[chosen.length]
    if (!next) {
      if (closes(problem, chosen)) {
        found.push(chosen)
      }
      return
    }
    if (
      cost + next.cost > budget + 1e-6 ||
      NEEDS.some((need, at) => has[at]! + next.gives[at]! < askedOf(problem, need))
    ) {
      return
    }
    for (const one of levels[chosen.length]!) {
      if (isAmong(chosen, one)) {
        continue
      }
      go(
        [...chosen, one],
        NEEDS.map((need, at) => has[at]! + one.gives[need]),
        cost + one.cost
      )
    }
  }
  go(
    [],
    NEEDS.map((need) => problem.has[need]),
    0
  )
  return found
}

/** The few best sets, the first being the one to buy: a little weaker with more substitutes goes before
 *  a stronger one that a single sale would undo. */
export function solveSet(problem: SetProblem): readonly GearSet[] {
  const strengthOf = (chosen: readonly SetOffer[]): number =>
    sum(chosen.map(({ strength }) => strength)) / Math.max(1, chosen.length)
  const all = closing(problem)
    .map((chosen) => ({ chosen, strength: strengthOf(chosen), cost: costOf(chosen) }))
    .toSorted((a, b) => b.strength - a.strength || a.cost - b.cost)
  let best: { readonly set: GearSet; readonly value: number }[] = []
  for (const { chosen, strength, cost } of all) {
    const least = best.length === MOST_SETS ? best.at(-1)!.value : -Infinity
    // Not even with every substitute would it, or any after it, get in.
    if (strength + SPARE_WORTH * ENOUGH_SPARES < least) {
      break
    }
    const spares = new Map(
      problem.places.map((place) => [place, sparesAt(problem, chosen, place)] as const)
    )
    const fewest = Math.min(...spares.values())
    const value = strength + SPARE_WORTH * Math.min(fewest, ENOUGH_SPARES)
    best = [...best, { set: { chosen, spares, cost }, value }]
      .toSorted((a, b) => b.value - a.value || a.set.cost - b.set.cost)
      .slice(0, MOST_SETS)
  }
  // One that may be begun goes before any that may not, whatever its strength.
  return best.map(({ set }) => set).toSorted((a, b) => Number(mayBegin(b)) - Number(mayBegin(a)))
}

export const mayBegin = ({ spares }: Pick<GearSet, 'spares'>): boolean =>
  [...spares.values()].every((many) => many >= LEAST_SPARES)

/** The rarest first, so that what is hard to find again is bought while the rest can still change. */
export const buyingOrder = ({ chosen, spares }: GearSet): readonly SetOffer[] =>
  chosen.toSorted(
    (a, b) =>
      spares.get(a.place)! - spares.get(b.place)! ||
      Number(EASY.includes(a.place)) - Number(EASY.includes(b.place))
  )

export type WhyNoSet = {
  /** Places with nothing to choose from. */
  readonly empty: readonly ShopPlace[]
  /** Missing even with what brings most of it in every place. */
  readonly short: readonly Lack[]
  /** How much more the cheapest of each place costs. */
  readonly over: number
}

export function whyNoSet(problem: SetProblem): WhyNoSet {
  const levels = problem.places.map((place) => ({
    place,
    offers: problem.offers.filter((one) => one.place === place)
  }))
  const filled = levels.filter(({ offers }) => offers.length > 0)
  const best = (need: Need): number =>
    sum(filled.map(({ offers }) => Math.max(...offers.map(({ gives }) => gives[need]))))
  const cheapest = sum(filled.map(({ offers }) => Math.min(...offers.map(({ cost }) => cost))))
  return {
    empty: levels.flatMap(({ place, offers }) => (offers.length === 0 ? [place] : [])),
    short: NEEDS.flatMap((need) => {
      const by = askedOf(problem, need) - problem.has[need] - best(need)
      return by > 0 ? [{ need, by }] : []
    }),
    over: Math.max(0, cheapest - problem.budget)
  }
}

export type ArmourRune = { readonly name: string; readonly level: number; readonly gives: Tally }
export type RunePut = { readonly slot: string; readonly name: string; readonly need: Need }

/** The runes that close what is missing in the sockets that are free, or null when they do not. */
export function runesFor(
  lacks: readonly Lack[],
  sockets: readonly { readonly slot: string; readonly count: number }[],
  runes: readonly ArmourRune[],
  level: number
): readonly RunePut[] | null {
  // In a weapon the same rune does something else.
  const free = sockets
    .filter(({ slot }) => !slot.startsWith('Weapon'))
    .flatMap(({ slot, count }) => Array.from({ length: count }, () => slot))
  const put: RunePut[] = []
  for (const { need, by } of lacks) {
    const usable = runes.filter((one) => one.level <= level && one.gives[need] > 0)
    let left = by
    while (left > 0) {
      const slot = free.shift()
      // The smallest that is enough is the cheapest; without one, the greatest.
      const enough = usable
        .filter(({ gives }) => gives[need] >= left)
        .toSorted((a, b) => a.gives[need] - b.gives[need])[0]
      const one = enough ?? usable.toSorted((a, b) => b.gives[need] - a.gives[need])[0]
      if (!slot || !one) {
        return null
      }
      put.push({ slot, name: one.name, need })
      left -= one.gives[need]
    }
  }
  return put
}
