import {
  allOf,
  bestOf,
  LEAST,
  MOST_MODS,
  stepOf,
  type Asked,
  type SearchStep
} from './asked-groups'
import { askedOf, type AskedLines } from './asked-lines'
import { offersLike } from './base-search'
import type { ItemLines } from './copied-lines'
import { onEqualFooting } from './equal-footing'
import type { Likeness } from './likeness'
import { isInDamage, isOnlyInDamage } from './line-worth'
import { areAtBest, shownOf } from './shown-numbers'
import type { TradeQuery, TradeStatGroup } from './trade-link'
import { readLine, type TradeStats } from './trade-stats'
import type { ValueSearch } from './value-search'

const LEVELS_ABOVE = 2
/** From this part of the damage on, a weapon is bought for its physical damage. */
const MOSTLY_PHYSICAL = 0.75
const DAMAGE_WORTH = 6
const WORTH_ASKING = 0.3
/** When not even the best of them is worth much, from this part of it. */
const BESIDE_THE_BEST = 0.2

export type Searched = Pick<ValueSearch, 'query' | 'blind' | 'like' | 'unsaid'>

/** All that may make a price. The rest is still compared. */
export const worthAsking = (asked: readonly Asked[]): readonly Asked[] => {
  const paid = asked.filter(({ isIdle }) => !isIdle)
  const most = Math.max(...paid.map(({ worth }) => worth))
  return bestOf(paid, MOST_MODS, Math.min(WORTH_ASKING, most * BESIDE_THE_BEST))
}
export const partsOf = ({ asked, compared }: AskedLines): Likeness => [
  ...asked.flatMap(({ like }) => like ?? []),
  ...compared
]

/** The line that gives the most of the damage, when no better one of its kind comes. */
function bestOfDamage(item: ItemLines, stats: TradeStats, share: number): Asked | undefined {
  const lines = item.mods.filter((line) => isOnlyInDamage(readLine(line).shape))
  return askedOf(lines, item, stats, share)
    .asked.filter(
      ({ isTop, like }) =>
        like?.keys[0]?.startsWith('adds ') &&
        (isTop ||
          lines.some(
            (line) => item.tiers.get(line) === 1 && like.keys.includes(readLine(line).shape)
          ))
    )
    .toSorted((a, b) => b.like!.value - a.like!.value)[0]
}

/** What a weapon does, its level and what it has beside the damage. */
export function weaponQuery(
  item: ItemLines,
  category: string,
  stats: TradeStats,
  step: SearchStep
): Searched & Pick<ValueSearch, 'closest'> {
  const share = LEAST[step].shown
  // One still to be made is bought for its two lines, and not for the damage it does now.
  const isDamage = (line: string): boolean =>
    item.rarity !== 'Magic' && isOnlyInDamage(readLine(line).shape)
  const mods = askedOf(
    item.mods.filter((line) => !isDamage(line)),
    item,
    stats,
    LEAST[step].mod
  )
  const asked = worthAsking(mods.asked)
  const { physical, whole } = onEqualFooting(item)
  const isPhysical = physical >= whole * MOSTLY_PHYSICAL
  const damage = shownOf(
    item.mods.filter(isDamage),
    [isPhysical ? ['pdps', physical] : ['dps', whole]],
    DAMAGE_WORTH,
    share,
    areAtBest(item, isInDamage)
  )
  const query = (stats: TradeStatGroup[]): TradeQuery => ({
    status: { option: 'securable' },
    stats,
    filters: {
      type_filters: {
        filters: {
          category: { option: category },
          // One that is still to be made is bought for that, and a rare has no place left.
          rarity: { option: item.rarity === 'Magic' ? 'magic' : 'nonunique' }
        }
      },
      equipment_filters: { filters: damage.least },
      req_filters: { filters: { lvl: { max: item.level + LEVELS_ABOVE } } },
      ...offersLike(item)
    }
  })
  const groups = stepOf(asked, step, { hasMore: asked.length > 0 })
  const best = step === 'usual' && bestOfDamage(item, stats, LEAST[step].mod)
  return {
    blind: mods.blind,
    unsaid: mods.unsaid,
    like: [...damage.like, ...partsOf(mods)],
    query: query(groups),
    ...(best && { closest: query([...groups, ...allOf([best])]) })
  }
}
