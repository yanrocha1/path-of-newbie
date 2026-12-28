import type { CopiedKind } from '../copied-item/item-text'
import {
  allOf,
  BESIDE_BEST,
  bestOf,
  LEAST,
  MOST_MODS,
  stepOf,
  type Asked,
  type SearchStep,
  withoutWeakest
} from './asked-groups'
import { ALL_RESISTANCES, resistanceIn } from './ad-values'
import {
  ARMOUR,
  askedOf,
  CATEGORIES,
  isAtBest,
  leastGiven,
  likeOf,
  nameOnSite,
  NOTHING_GIVEN,
  withLine
} from './asked-lines'
import { areAtBest, shownOf, type Shown } from './shown-numbers'
import type { ItemLines } from './copied-lines'
import { onEqualFooting } from './equal-footing'
import type { Likeness } from './likeness'
import { isInDamage, isInDefences } from './line-worth'
import type { TradeQuery, TradeStatGroup } from './trade-link'
import { readLine, tabletShape, type TradeStats } from './trade-stats'
import { USES_LEFT } from './unsure-filters'
import { hasUnknownLine, headerSearch, isPaidFor } from './waystone-value'

const LEVELS_ABOVE = 2
const MOST_WEAPON_MODS = 3
/** From this part of the damage on, a weapon is bought for its physical damage. */
const MOSTLY_PHYSICAL = 0.75
/** As much as the best of its mods. */
const DEFENCES_WORTH = 3
const DAMAGE_WORTH = 6
const WORTH_ASKING = 0.3
const WORTH_ASKING_WEAPON = 1.2
const RESISTANCES_WEIGHT = 3.5
const RESISTANCES_TOP = 90
/** From these item levels on, better mods may come. */
const ITEM_LEVELS = [1, 33, 45, 55, 60, 65, 70, 75, 79, 82]

/** Runes fit in these; with one place more than usual, it is another item. */
const TWO_PLACES: ReadonlySet<CopiedKind | null> = new Set<CopiedKind>([
  'body',
  'staff',
  'quarterstaff',
  'twoHandMace',
  'twoHandAxe',
  'twoHandSword',
  'bow',
  'crossbow',
  'talisman'
])
/** Only made of mods that go together: with one of them alone, it is worth little. */
const JEWEL: CopiedKind = 'jewel'

export { nameOnSite }

export type ValueSearch = {
  readonly query: TradeQuery
  /** By the base alone, so what it says lasts longer. */
  readonly byBase: boolean
  /** One of its mods has no name on the site's list, so the item may be worth more than what is found. */
  readonly blind: boolean
  /** What it shows of itself was not all understood, or has no name on that list: those found only say
   *  what it is worth at least. */
  readonly isUnread?: true
  /** It has mods of its own, so no other is just like it. */
  readonly isOwn: boolean
  /** What makes its price, to tell those as good as it from the worse ones. */
  readonly like?: Likeness
  /** For a closer look; none when a wider or a narrower search would say nothing more. */
  readonly closer?: { readonly looser: TradeQuery; readonly tighter: TradeQuery }
}

/** The defences the piece shows, when its own mods made them what they are; a plain base has them too. */
function defencesOf(item: ItemLines, share: number): Shown {
  if (!ARMOUR.has(item.kind) || !item.mods.some((line) => isInDefences(readLine(line).shape))) {
    return { least: {}, like: [] }
  }
  const { ar, ev, es } = onEqualFooting(item).defences
  return shownOf(
    [
      ['ar', ar],
      ['ev', ev],
      ['es', es]
    ],
    DEFENCES_WORTH,
    share,
    areAtBest(item.mods, isInDefences)
  )
}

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

/** A place for runes more than the item usually has. */
export function moreSockets({ kind, sockets }: ItemLines): { rune_sockets?: { min: number } } {
  const usual = TWO_PLACES.has(kind) ? 2 : 1
  return sockets > usual ? { rune_sockets: { min: sockets } } : {}
}
const equipment = (filters: Record<string, { min: number } | undefined>) =>
  Object.keys(filters).length > 0
    ? { equipment_filters: { filters: filters as Record<string, { min: number }> } }
    : {}

function weaponQuery(
  item: ItemLines,
  category: string,
  stats: TradeStats,
  step: SearchStep
): Pick<ValueSearch, 'query' | 'blind' | 'like'> {
  const share = LEAST[step].damage
  const mods = askedOf(
    item.mods.filter((line) => !isInDamage(readLine(line).shape)),
    item,
    stats,
    share
  )
  const asked = bestOf(mods.asked, MOST_WEAPON_MODS, WORTH_ASKING_WEAPON)
  const { physical, whole } = onEqualFooting(item)
  const isPhysical = physical >= whole * MOSTLY_PHYSICAL
  const damage = shownOf(
    [isPhysical ? ['pdps', physical] : ['dps', whole]],
    DAMAGE_WORTH,
    share,
    areAtBest(item.mods, isInDamage)
  )
  return {
    blind: mods.blind,
    like: [...damage.like, ...asked.flatMap(({ like }) => like ?? [])],
    query: {
      status: { option: 'securable' },
      stats: allOf(step === 'looser' && asked.length > 0 ? withoutWeakest(asked) : asked),
      filters: {
        type_filters: {
          filters: { category: { option: category }, rarity: { option: 'nonunique' } }
        },
        equipment_filters: { filters: damage.least },
        req_filters: { filters: { lvl: { max: item.level + LEVELS_ABOVE } } },
        ...offersLike(item)
      }
    }
  }
}

/** From this item level on, the same mods may come. Never a most: a higher one may have them too. */
function levelFrom({ itemLevel, itemClass }: ItemLines): { ilvl?: { min: number } } {
  const from = ITEM_LEVELS.findLast((one) => one <= (itemLevel ?? 0))
  return from === undefined || UNWORN.includes(itemClass) ? {} : { ilvl: { min: from } }
}
/** The level of these changes nothing in what they do. */
const UNWORN: readonly string[] = ['Waystones', 'Tablet']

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
const isNothing = (item: ItemLines, stats: TradeStats): boolean =>
  item.base === null && !item.implicits.some((line) => stats.has(tabletShape(line)))

function plainSearch(item: ItemLines, stats: TradeStats): ValueSearch {
  return {
    byBase: true,
    blind: false,
    isOwn: false,
    query: {
      status: { option: 'securable' },
      ...(item.base !== null && { type: item.base }),
      stats: usesLeft(item, stats),
      filters: {
        type_filters: { filters: { rarity: { option: 'normal' }, ...levelFrom(item) } },
        ...equipment(moreSockets(item)),
        ...offersLike(item)
      }
    }
  }
}

function pieceQuery(
  item: ItemLines,
  stats: TradeStats,
  step: SearchStep,
  share: number = LEAST[step].mod
): Pick<ValueSearch, 'query' | 'blind' | 'byBase' | 'like'> {
  const resistance = [...item.implicits, ...item.mods]
    .filter((line) => resistanceIn(line) > 0)
    .reduce((sum, line) => withLine(sum, line, resistanceIn(line)), NOTHING_GIVEN)
  const { least: defences, like: likeDefences } = defencesOf(item, share)
  const hasDefences = Object.keys(defences).length > 0
  const isWaystone = item.itemClass === 'Waystones'
  const isOnSite = (line: string): boolean => nameOnSite(readLine(line).shape, item, stats) !== null
  const header = headerSearch(item, step, share)
  const { asked: mods, blind } = askedOf(
    item.mods
      .filter((line) => !isWaystone || isPaidFor(line))
      .filter((line) => resistanceIn(line) === 0)
      .filter((line) => !hasDefences || !isInDefences(readLine(line).shape)),
    item,
    stats,
    share
  )
  const worth = RESISTANCES_WEIGHT * Math.min(1, resistance.value / RESISTANCES_TOP)
  const together: Asked = {
    worth,
    filters: [{ id: ALL_RESISTANCES, value: { min: leastGiven(resistance, share) } }],
    isTop: isAtBest(resistance),
    like: likeOf(resistance, worth, [ALL_RESISTANCES])
  }
  const asked = bestOf(resistance.value > 0 ? [together, ...mods] : mods, MOST_MODS, WORTH_ASKING)
  const hasBest =
    asked.some(({ isTop }) => isTop) || likeDefences.some(({ topFrom }) => topFrom !== undefined)
  if (hasBest && step === 'usual' && share !== BESIDE_BEST) {
    return pieceQuery(item, stats, step, BESIDE_BEST)
  }
  // One that is still to be made is bought for its base; with nothing to ask for, so is any other.
  const isToMake = item.rarity === 'Magic'
  const isPlain = asked.length + header.like.length === 0 && !hasDefences
  const category = isToMake || isPlain ? undefined : CATEGORIES.get(item.kind ?? '')
  const isAll = item.kind === JEWEL && step !== 'looser'
  return {
    byBase: isPlain,
    blind: blind || (isWaystone && hasUnknownLine(item, isOnSite)),
    ...(!isPlain && {
      like: [...likeDefences, ...header.like, ...asked.flatMap(({ like }) => like ?? [])]
    }),
    query: {
      status: { option: 'securable' },
      ...(category === undefined && item.base !== null && { type: item.base }),
      stats: [
        ...(isAll ? allOf(asked) : stepOf(asked, step, hasDefences)),
        ...usesLeft(item, stats)
      ],
      filters: {
        type_filters: {
          filters: {
            ...(category !== undefined && { category: { option: category } }),
            rarity: { option: isToMake ? 'magic' : 'nonunique' },
            ...(isToMake && levelFrom(item))
          }
        },
        ...header.filters,
        ...equipment({ ...defences, ...(isToMake && moreSockets(item)) }),
        ...offersLike(item)
      }
    }
  }
}

/** The search for what others ask for an item like this one, made only of what the item says. Null when
 *  it does not say which item it is. */
export function valueSearch(item: ItemLines, stats: TradeStats): ValueSearch | null {
  if (isNothing(item, stats)) {
    return null
  }
  if (item.rarity === 'Normal') {
    return plainSearch(item, stats)
  }
  const category = CATEGORIES.get(item.kind ?? '')
  const isWeapon = category?.startsWith('weapon.') && item.damagePerSecond !== null
  const search = (step: SearchStep) =>
    category && isWeapon
      ? { byBase: false, ...weaponQuery(item, category, stats, step) }
      : pieceQuery(item, stats, step)
  const usual = search('usual')
  return {
    ...usual,
    ...(usual.blind && { isUnread: true }),
    isOwn: !usual.byBase,
    ...(!usual.byBase && {
      closer: { looser: search('looser').query, tighter: search('tighter').query }
    })
  }
}
