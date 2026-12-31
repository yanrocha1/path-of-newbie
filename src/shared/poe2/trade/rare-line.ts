import type { CopiedKind } from '../copied-item/item-text'
import { allOf, LEAST } from './asked-groups'
import { askedOf, CATEGORIES } from './asked-lines'
import { amountIn } from './listed-range'
import type { ItemLines } from './copied-lines'
import type { CopiedWorth } from './copied-worth'
import type { Answer, Second } from './second-search'
import type { TradeQuery, TradeStatGroup } from './trade-link'
import type { TradeStats } from './trade-stats'
import { alsoOf } from './wand-trio'

/** A line that somebody always pays for, whatever else the item has. `from`: the least of it that does. How
 *  much they pay is only ever read from the ads. */
const RARE_LINES: readonly {
  readonly on: CopiedKind
  readonly line: RegExp
  readonly from: number
}[] = [
  { on: 'amulet', line: /^# to level of all skills$/, from: 1 },
  { on: 'amulet', line: /^# to level of all (?:\w+ )+skills$/, from: 3 },
  { on: 'belt', line: /^minions' strikes have melee splash$/, from: 0 }
]

/** Beside one other line that is asked for, the wider search may ask for just the same: then the rare line alone
 *  finds more. Asking any less of it, it already finds those a little weaker, that say more of the price.
 *  With more, the wider one asks for the rare line and the best of them, and those with the rare one alone ask for
 *  far less: at two, an amulet went from 3 divine to 5 chaos. */
const MOST_BESIDE = 1

type Filter = TradeStatGroup['filters'][number]
const filtersOf = (groups: readonly TradeStatGroup[]): readonly Filter[] =>
  groups.flatMap(({ filters }): readonly Filter[] => filters)
const leastIn = ({ stats }: TradeQuery, id: string): number => {
  const value = filtersOf(stats).find((one) => one.id === id)?.value
  return value && 'min' in value ? (value.min ?? 0) : 0
}

export type RareSearch = {
  /** `rare`: its rare line alone. `wider`: the wider one, that never lets go of the rare line. */
  readonly how: 'rare' | 'wider'
  readonly query: TradeQuery
}

/** What is asked for in the place of the wider search, with as much of the rare line as the item has. Null for
 *  an item without one. */
export function rareLineSearch(
  item: ItemLines,
  usual: TradeQuery,
  wider: TradeQuery,
  stats: TradeStats
): RareSearch | null {
  const category = CATEGORIES.get(item.kind ?? '')
  const rares = RARE_LINES.filter(({ on }) => on === item.kind)
  if (!category || rares.length === 0) {
    return null
  }
  const [rare] = askedOf(item.mods, item, stats, LEAST.usual.mod)
    .asked.filter(({ like }) =>
      rares.some(({ line, from }) => like && line.test(like.keys[0]!) && like.value >= from)
    )
    .toSorted((a, b) => b.worth - a.worth)
  if (!rare) {
    return null
  }
  const names = new Set(rare.filters.map(({ id }) => id))
  const beside = usual.stats.filter(({ filters }) => !filters.some(({ id }) => names.has(id)))
  const isLoosened = filtersOf(beside).some(({ id }) => leastIn(wider, id) < leastIn(usual, id))
  const { type_filters: type, misc_filters, trade_filters } = wider.filters
  const rarity = type.filters.rarity!
  return beside.length > MOST_BESIDE || isLoosened
    ? {
        how: 'wider',
        query: { ...wider, stats: [...wider.stats, ...alsoOf(wider.stats, [[rare]])] }
      }
    : {
        how: 'rare',
        query: {
          status: wider.status,
          stats: allOf([rare]),
          // Those of another state have another price, and one seller alone could fill the whole reading.
          filters: {
            type_filters: { filters: { category: { option: category }, rarity } },
            misc_filters,
            trade_filters
          }
        }
      }
}

const ROUNDED = 1.001
/** Never below the cheapest of those with its rare line: then the two do not agree, and only from where it goes
 *  up is known. */
export function heldByRareLine(
  worth: CopiedWorth,
  next: Second | null,
  second: Answer | null | undefined,
  inExalted: (currency: string) => number | null
): CopiedWorth {
  if (worth.is !== 'range' || !next?.isRare) {
    return worth
  }
  const asks = (second?.listed ?? []).flatMap(({ amount, currency, instant }) => {
    const asked = instant ? amountIn({ low: amount, currency }, worth.currency, inExalted) : null
    return asked !== null && asked > 0 ? [asked] : []
  })
  const least = Math.min(...asks)
  if (asks.length === 0 || worth.low * ROUNDED >= least) {
    return worth
  }
  const { sale: _sale, glut: _glut, atMost: _most, also, ...rest } = worth
  return {
    ...rest,
    low: least,
    high: least,
    // What is told is of that search, and so are the ones for sale that the person sees.
    search: next.query,
    total: second?.total ?? rest.total,
    ...(also && {
      also: also.map((one) => {
        const amount = (one.high / worth.high) * least
        return { ...one, low: amount, high: amount }
      })
    }),
    trust: 'low',
    why: worth.why === 'unknown-mod' ? worth.why : 'only-worse',
    atLeast: true
  }
}
