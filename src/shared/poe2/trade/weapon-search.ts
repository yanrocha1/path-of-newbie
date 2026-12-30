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
import { strongOf, type Likeness } from './likeness'
import { isOnlyInDamage } from './line-worth'
import { shownOf } from './shown-numbers'
import type { TradeQuery, TradeStatGroup } from './trade-link'
import { readLine, type TradeStats } from './trade-stats'
import type { ValueSearch } from './value-search'

const LEVELS_ABOVE = 2
/** From this part of the damage on, a weapon is bought for its physical damage. */
const MOSTLY_PHYSICAL = 0.75
const DAMAGE_WORTH = 6
/** Less than this of a line that pays is as good as none. */
const WORTH_ASKING = 1
/** When not even the best of them is worth much, from this part of it. */
const BESIDE_THE_BEST = 0.4

export type Searched = Pick<ValueSearch, 'query' | 'blind' | 'like' | 'unsaid'>

/** All that makes the price. What nobody pays for beside it would leave only a few, and all dear: it is
 *  only compared. */
export const worthAsking = (
  asked: readonly Asked[],
  /** What the piece shows is asked for too, and that is what pays. */
  hasMore: boolean
): readonly Asked[] => {
  const paid = strongOf(
    asked.filter(({ isIdle }) => !isIdle),
    hasMore
  )
  const most = Math.max(...paid.map(({ worth }) => worth))
  return bestOf(
    paid,
    MOST_MODS,
    hasMore ? WORTH_ASKING : Math.min(WORTH_ASKING, most * BESIDE_THE_BEST)
  )
}
export const partsOf = ({ asked, compared }: AskedLines): Likeness => [
  ...asked.flatMap(({ like }) => like ?? []),
  ...compared
]

/** The line that gives the most of the damage, when no better one of its kind comes. */
function bestOfDamage(item: ItemLines, stats: TradeStats, share: number): Asked | undefined {
  const lines = item.mods.filter((line) => isOnlyInDamage(readLine(line).shape))
  return askedOf(lines, item, stats, share)
    .asked.filter(({ isTop, like }) => like?.keys[0]?.startsWith('adds ') && isTop)
    .toSorted((a, b) => b.like!.value - a.like!.value)[0]
}

/** The one number of its damage that people buy it for. */
export function damageShown(item: ItemLines): readonly ['pdps' | 'dps', number] {
  const { physical, whole } = onEqualFooting(item)
  return physical >= whole * MOSTLY_PHYSICAL ? ['pdps', physical] : ['dps', whole]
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
  const asked = worthAsking(mods.asked, item.rarity !== 'Magic')
  const damage = shownOf(item.mods.filter(isDamage), [damageShown(item)], DAMAGE_WORTH, share)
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
