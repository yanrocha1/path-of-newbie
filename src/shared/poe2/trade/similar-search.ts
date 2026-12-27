import type { Poe2PieceFacts } from '../engine/piece-judgement'
import type { TradeQuery, TradeStatGroup } from './trade-link'
import { namesToAsk } from './trade-stats'

/** The site refuses searches that are too complex; a mod may take more than one id. */
const MOST_MODS = 7
const ALMOST = 0.9
/** The best mods set the price, so the search asks for all of them and for half of the others. */
const ALWAYS_ASKED = 3
const TOP_TIERS = 2

const leastOf = (value: number): number =>
  Number.isInteger(value) ? Math.floor(value * ALMOST) : Math.floor(value * ALMOST * 10) / 10

/** A search for what others ask for an item like this one. Null when it has nothing to search by. */
export function similarSearch(facts: Poe2PieceFacts): TradeQuery | null {
  if (facts.unique) {
    return facts.title === null
      ? null
      : {
          status: { option: 'securable' },
          name: facts.title,
          type: facts.base,
          stats: [{ type: 'and', filters: [] }],
          filters: { type_filters: { filters: { rarity: { option: 'unique' } } } }
        }
  }
  const mods = facts.mods
    .filter(({ ids, value }) => ids.length > 0 && value > 0)
    .toSorted((a, b) => (a.tier ?? Infinity) - (b.tier ?? Infinity))
    .slice(0, MOST_MODS)
  if (mods.length === 0 || facts.category === null) {
    return null
  }
  const filtersOf = ({ ids, value }: (typeof mods)[number]) =>
    namesToAsk(ids).map((id) => ({ id, value: { min: leastOf(value) } }))
  const best = mods.filter(({ tier }) => tier !== null && tier <= TOP_TIERS).slice(0, ALWAYS_ASKED)
  const others = mods.filter((mod) => !best.includes(mod))
  const stats: TradeStatGroup[] = [
    ...best.map((mod) => ({ type: 'count' as const, value: { min: 1 }, filters: filtersOf(mod) })),
    ...(others.length > 0
      ? [
          {
            type: 'count' as const,
            value: { min: Math.ceil(others.length / 2) },
            filters: others.flatMap(filtersOf)
          }
        ]
      : [])
  ]
  return {
    status: { option: 'securable' },
    stats,
    filters: {
      type_filters: {
        filters: { category: { option: facts.category }, rarity: { option: 'nonunique' } }
      }
    }
  }
}
