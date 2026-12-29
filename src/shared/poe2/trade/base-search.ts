import { isRelic, type ItemLines } from './copied-lines'
import type { TradeQuery, TradeStatGroup } from './trade-link'
import { tabletShape, type TradeStats } from './trade-stats'
import { USES_LEFT } from './unsure-filters'

/** Which offers may answer for an item: only those in the same state. What is corrupted, mirrored or
 *  sanctified can no longer be changed and has another price, and the cheapest would answer for both. */
export const offersLike = ({ corrupted, mirrored, sanctified }: ItemLines) =>
  ({
    misc_filters: {
      filters: {
        corrupted: { option: String(corrupted) },
        ...(mirrored && { mirrored: { option: 'true' } }),
        ...(sanctified && { sanctified: { option: 'true' } })
      }
    },
    // One for each seller.
    trade_filters: { filters: { collapse: { option: 'true' } } }
  }) as const

/** The site has relics apart, for one whose base has no certain English. */
const RELIC = 'sanctum.relic'

/** Which tablet it is, by what it does to a map, and at least as many uses as this one has. */
export function usesLeft({ uses, implicits }: ItemLines, stats: TradeStats): TradeStatGroup[] {
  const value = uses !== null && uses > 0 ? { value: { min: uses } } : {}
  const [id] = implicits.flatMap((line) => stats.get(tabletShape(line)) ?? [])
  return id
    ? [{ type: 'and', filters: [{ id, ...value }] }]
    : value.value
      ? [{ type: 'count', value: { min: 1 }, filters: [{ id: USES_LEFT, ...value }] }]
      : []
}

/** Neither its base nor what it does to a map: anything for sale would answer for it. */
export const isNothing = (item: ItemLines, stats: TradeStats): boolean =>
  item.base === null &&
  !isRelic(item) &&
  !item.implicits.some((line) => stats.has(tabletShape(line)))

/** Which one it is, without any of its lines. */
export const baseOf = (item: ItemLines): { type?: string; category?: { option: string } } =>
  item.base !== null ? { type: item.base } : isRelic(item) ? { category: { option: RELIC } } : {}

/** The base alone, for when nothing like the item came, or while the game keeps back what it has. */
export function baseQuery(item: ItemLines, stats: TradeStats): TradeQuery {
  const { type, category } = baseOf(item)
  const { misc_filters: misc, ...others } = offersLike(item)
  const rarity = item.unidentified ? item.rarity.toLowerCase() : 'nonunique'
  return {
    status: { option: 'securable' },
    ...(type && { type }),
    stats: usesLeft(item, stats),
    filters: {
      type_filters: { filters: { ...(category && { category }), rarity: { option: rarity } } },
      misc_filters: {
        filters: { ...misc.filters, ...(item.unidentified && { identified: { option: 'false' } }) }
      },
      ...others
    }
  }
}
