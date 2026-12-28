/** A pretend market of our own making: what each item is really worth is known, so an answer can be
 *  measured. It proves nothing of the real one. */
import type { Listed } from './listed-range'
import { makeGood, type League, type PretendGood } from './pretend-goods.test-support'
import {
  bell,
  between,
  PRETEND_KINDS,
  PRETEND_KIND_NAMES,
  randomOf,
  type PretendKind,
  type Mod
} from './pretend-kinds.test-support'
import type { TradeQuery, TradeStatFilter } from './trade-link'
import type { TradeStats } from './trade-stats'

const HOUR = 3_600_000
const DAY = 24 * HOUR
export const NOW = Date.parse('2030-01-10T12:00:00Z')

/** How people sell and what they want. `other` is as far from the first as a market still is one: the limits
 *  of the app were never chosen in it. */
const USUAL = {
  ads: 1600,
  fair: 0.66,
  above: 0.12,
  apart: 0.22,
  atOnce: 0.8,
  taste: 0.25,
  moved: [0.6, 1.5]
} as const
const MARKETS = {
  usual: USUAL,
  // So many for sale that the ten cheapest are all worse than a good one.
  crowded: { ...USUAL, ads: 8000 },
  // Fewer ads, twice as many that never sell, prices all over, and people want other things than the app thinks.
  other: {
    ads: 600,
    fair: 0.45,
    above: 0,
    apart: 0.45,
    atOnce: 0.4,
    taste: 0.45,
    moved: [0.2, 2.5]
  }
} as const
export type MarketKind = keyof typeof MARKETS
type Habits = (typeof MARKETS)[MarketKind]

type Ad = Listed & { readonly good: PretendGood; readonly sortedBy: number }

/** In the coin most people would ask in, as a number most people would write. */
function writtenPrice(
  asks: number,
  { random, rates }: League
): { amount: number; currency: string } {
  const divine = asks / rates.divine!
  const currency =
    divine >= 1
      ? random() < 0.85
        ? 'divine'
        : 'exalted'
      : random() < 0.75
        ? 'exalted'
        : asks / rates.chaos! >= 1
          ? 'chaos'
          : 'exalted'
  const amount = asks / rates[currency]!
  const round =
    amount >= 20
      ? Math.round(amount / 5) * 5
      : amount >= 3
        ? Math.round(amount)
        : Math.max(1, Math.round(amount * 2)) / 2
  return { amount: currency === 'exalted' ? Math.max(1, Math.round(round)) : round, currency }
}

function listAd(good: PretendGood, league: League, seller: string, habits: Habits): Ad {
  const { random, rates } = league
  // Of what many people look for, a mistake is bought in minutes.
  const who = random() * (good.rarity === 'Unique' && random() < 0.7 ? 0.97 : 1)
  const old = (from: number, to: number): number => NOW - between(random, from, to)
  // What is too cheap is bought at once, so little of it is there at any time; what is too dear stays.
  const [asks, listedAt, instant] =
    who < habits.fair
      ? [
          good.worth * Math.exp(habits.above + bell(random) * habits.apart),
          NOW + Math.log(1 - random()) * DAY,
          random() < habits.atOnce
        ]
      : who < habits.fair + 0.09
        ? [good.worth * between(random, 0.55, 0.85), old(0, 6 * HOUR), true]
        : who < 0.97
          ? [
              good.worth * between(random, 1.3, 3.5),
              old(2 * DAY, 20 * DAY),
              random() < habits.atOnce
            ]
          : who < 0.98
            ? [good.worth * between(random, 0.05, 0.35), old(0, HOUR), true]
            : // Bought at once, a bait would be sold: it only lasts where the seller has to answer.
              [good.worth * between(random, 0.03, 0.3), old(DAY, 9 * DAY), random() < 0.05]
  const isOdd = random() < 0.04
  const { amount, currency } = isOdd
    ? {
        amount: Math.max(1, Math.round(asks / rates.annul!)),
        currency: random() < 0.5 ? 'annul' : 'pretend'
      }
    : writtenPrice(asks!, league)
  return {
    amount,
    currency,
    instant: instant!,
    seller,
    listedAt: listedAt!,
    good,
    sortedBy: amount * (rates[currency] ?? rates.annul!)
  }
}

export type PretendMarket = {
  readonly search: (query: TradeQuery) => {
    readonly total: number
    readonly listed: readonly Listed[]
  }
  /** Others of the same kind, that are not for sale. */
  readonly targets: readonly PretendGood[]
  /** What the app believes one of a currency is worth. */
  readonly inExalted: (currency: string) => number | null
  /** The rates of the app are of another day, and wrong. */
  readonly oldRates: boolean
}

type Range = { readonly min?: number; readonly max?: number; readonly option?: string }
const isIn = (value: number | undefined, { min = -Infinity, max = Infinity }: Range): boolean =>
  value !== undefined && value >= min && value <= max

const ALL_ELEMENTS = 'pseudo.pseudo_total_elemental_resistance'
const ELEMENTS: ReadonlySet<string> = new Set(
  ['fire', 'cold', 'lightning'].map((one) => `#% to ${one} resistance`)
)

function answers(
  good: PretendGood,
  query: TradeQuery,
  shapeOf: ReadonlyMap<string, string>
): boolean {
  const { filters, stats, type, name } = query
  const of = (group: keyof TradeQuery['filters']): Record<string, Range | undefined> =>
    (filters[group]?.filters ?? {}) as Record<string, Range | undefined>
  const { category, rarity } = of('type_filters')
  const { corrupted } = of('misc_filters')
  const { lvl } = of('req_filters')
  const has = ({ id, value = {} }: TradeStatFilter): boolean => {
    const wanted = shapeOf.get(id)
    let [sum, isThere] = [0, false]
    for (const { shape, value: own } of good.lines) {
      if (id === ALL_ELEMENTS ? ELEMENTS.has(shape) : shape === wanted) {
        sum += own
        isThere = true
      }
    }
    return isThere && isIn(sum, value)
  }
  return (
    (type === undefined || type === good.base) &&
    (name === undefined || name === good.name) &&
    (category?.option === undefined || category.option === PRETEND_KINDS[good.kind].category) &&
    (rarity?.option !== 'unique' || good.rarity === 'Unique') &&
    (rarity?.option !== 'nonunique' || good.rarity !== 'Unique') &&
    (corrupted?.option === undefined || corrupted.option === String(good.corrupted)) &&
    (lvl === undefined || isIn(good.level, lvl)) &&
    Object.entries(of('equipment_filters')).every(([what, range]) =>
      isIn(good.equipment[what], range ?? {})
    ) &&
    stats.every((group) => {
      if (group.type === 'and') {
        return group.filters.every(has)
      }
      return group.type === 'count' && group.filters.filter(has).length >= group.value.min
    })
  )
}

const known = new WeakMap<TradeStats, ReadonlyMap<string, string>>()
function shapesOf(stats: TradeStats): ReadonlyMap<string, string> {
  const shapes =
    known.get(stats) ??
    new Map(
      [...stats].flatMap(([shape, ids]) =>
        ids.map((id) => [id, shape.replace(/ \(local\)$/, '')] as const)
      )
    )
  known.set(stats, shapes)
  return shapes
}

/** One kind of item in one league: who sells what, and items to price. */
export function pretendMarket(
  seed: number,
  kind: PretendKind,
  stats: TradeStats,
  { targets = 50, market = 'usual' as MarketKind } = {}
): PretendMarket {
  const habits = MARKETS[market]
  const random = randomOf(seed * 7919 + PRETEND_KIND_NAMES.indexOf(kind) * 104_729)
  const divine = between(random, 90, 420)
  const rates = {
    exalted: 1,
    chaos: between(random, 4, 14),
    divine,
    annul: between(random, 0.5, 40)
  }
  const wants = new Map<string, number>([
    ...(PRETEND_KINDS[kind].mods as readonly Mod[]).map(
      ([line, , , wanted]) =>
        [line, wanted * between(random, habits.moved[0], habits.moved[1])] as const
    ),
    ['defence', between(random, 0.5, 1.5)],
    ['damage', between(random, 0.8, 1.2)]
  ])
  const league: League = { random, wants, rates, taste: habits.taste }
  const crowd = Array.from({ length: 12 }, (_, at) => `crowd-${at}`)
  const ads = Array.from({ length: habits.ads }, (_, at) =>
    listAd(
      makeGood(kind, league),
      league,
      random() < 0.12 ? crowd[Math.floor(random() * crowd.length)]! : `seller-${at}`,
      habits
    )
  )
  // One market in ten has somebody listing good items for next to nothing, in a coin few use.
  if (random() < 0.1) {
    const good = ads.map((ad) => ad.good).toSorted((a, b) => b.worth - a.worth)
    good
      .slice(0, 200)
      .filter((_, at) => at % 8 === 0)
      .forEach((one, at) =>
        ads.push({
          amount: 1,
          currency: 'annul',
          instant: true,
          seller: `trick-${at}`,
          listedAt: NOW - HOUR,
          good: one,
          sortedBy: rates.annul
        })
      )
  }
  ads.sort((a, b) => a.sortedBy - b.sortedBy)
  const oldRates = random() < 0.15
  const wrong = (): number => Math.exp(bell(random) * (oldRates ? 0.25 : 0.03))
  const believed: Readonly<Record<string, number>> = {
    exalted: 1,
    chaos: rates.chaos * wrong(),
    divine: rates.divine * wrong(),
    annul: rates.annul * wrong()
  }
  const shapeOf = shapesOf(stats)
  return {
    targets: Array.from({ length: targets }, () => makeGood(kind, league)),
    oldRates,
    inExalted: (currency) => believed[currency] ?? null,
    search: (query) => {
      const found = ads.filter(
        ({ good, instant }) =>
          (instant || query.status.option === 'available') && answers(good, query, shapeOf)
      )
      const sellers = new Set<string>()
      const listed = found
        .filter(({ seller }) => !sellers.has(seller!) && sellers.add(seller!))
        .slice(0, 10)
        .map(({ good, sortedBy: _by, ...one }) => ({ ...one, gives: good.gives }))
      return { total: found.length, listed }
    }
  }
}
