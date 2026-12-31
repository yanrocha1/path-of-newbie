import type { CopiedKind } from '../copied-item/item-text'
import {
  BESIDE_BEST,
  bestOf,
  LEAST,
  MOST_MODS,
  stepOf,
  type Asked,
  type SearchStep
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
  pieceOf,
  withLine
} from './asked-lines'
import { shownOf, type Shown } from './shown-numbers'
import { baseOf, baseQuery, isNothing, offersLike, usesLeft } from './base-search'
import { isRelic, SEARCHED_UNWORN, type ItemLines } from './copied-lines'
import { onEqualFooting } from './equal-footing'
import type { Likeness } from './likeness'
import { isInDefences } from './line-worth'
import type { OwnSearch } from './own-search'
import type { NotCompared } from './not-compared'
import type { TradeQuery } from './trade-link'
import { rareLineSearch, type RareSearch } from './rare-line'
import { readLine, type TradeStats } from './trade-stats'
import { hasUnknownLine, headerSearch, paidLines } from './waystone-value'
import { alsoOf, wandTrio } from './wand-trio'
import { partsOf, weaponQuery, worthAsking, type Searched } from './weapon-search'

/** With less than half of a line, it is another item. */
const HALF = 0.5
/** Half of such a line is not in the elemental resistances. */
const WITH_CHAOS = /\bchaos\b/i
/** As much as the best of its mods. */
const DEFENCES_WORTH = 3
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

/** Seen in `irradiated-tablet.json`: the best two, its base and its uses are enough to find 26. */
const TABLET_ASKS = 3
const TABLET_CORE = 2
/** How much a line without a judgement pays is not known, so it only says that the tablet may be worth more. */
function ofTablet(mods: readonly Asked[]): readonly Asked[] {
  const judged = mods.filter(({ isSpecial }) => !isSpecial)
  return worthAsking(judged.length >= TABLET_CORE ? judged : mods, false).slice(0, TABLET_ASKS)
}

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
  /** Asked by the app itself when too few came: the weakest lines go first, and never the strongest. */
  readonly wider?: TradeQuery
  /** In the place of the wider one, for an item with a line that is paid for by itself. */
  readonly rare?: RareSearch
  /** It has the three things that make a wand. */
  readonly isTrio?: true
  /** In the place of the wider one for a wand with the three, as those without one of them count too. With less
   *  than two that have the three, they only say from where it goes up. */
  readonly anyWand?: TradeQuery
  /** For what sets it apart, asked by the app itself. */
  readonly own?: OwnSearch
  /** Of a focus, those with as much shield too. They only raise the value. */
  readonly shield?: TradeQuery
  /** With the best line of the damage too, only to say what the ones most like it ask. */
  readonly closest?: TradeQuery
  /** Its lines the site has no name for. */
  readonly unsaid?: readonly string[]
  /** What else it has that no search asks for. */
  readonly apart?: readonly NotCompared[]
  /** For a closer look; none when a wider or a narrower search would say nothing more. */
  readonly closer?: {
    readonly looser: TradeQuery
    readonly tighter: TradeQuery
    /** The wider one asks for the base alone. */
    readonly isLooserOfBase?: true
  }
  /** Only its base, its name or its category is asked for. */
  readonly ofBase?: true
  /** Some of its lines are left out of the search. */
  readonly isPartial?: true
  /** The app is not sure that the site knows it by this name. */
  readonly mayBeUnknown?: true
}

/** The defences the piece shows, when its own mods made them what they are; a plain base has them too. */
function defencesOf(item: ItemLines, share: number): Shown {
  if (!ARMOUR.has(item.kind) || !item.mods.some((line) => isInDefences(readLine(line).shape))) {
    return { least: {}, like: [] }
  }
  const { ar, ev, es } = onEqualFooting(item).defences
  return shownOf(
    item.mods.filter((line) => isInDefences(readLine(line).shape)),
    [
      ['ar', ar],
      ['ev', ev],
      ['es', es]
    ],
    DEFENCES_WORTH,
    share
  )
}

/** Seen in ads: from this shield up, the same focus asks for twice what it does up to 100. */
const MUCH_SHIELD = 130
/** Of a focus the shield counts also when all of it is of the base: the same search, for those with as much. */
function withShield(item: ItemLines, { filters, ...query }: TradeQuery): TradeQuery | null {
  const es = item.kind === 'focus' && item.rarity === 'Rare' ? onEqualFooting(item).defences.es : 0
  if (!es || es < MUCH_SHIELD || filters.equipment_filters?.filters.es) {
    return null
  }
  const least = { es: { min: Math.floor(es * LEAST.usual.shown) } }
  return {
    ...query,
    filters: {
      ...filters,
      equipment_filters: { filters: { ...filters.equipment_filters?.filters, ...least } }
    }
  }
}

/** A place for runes more than the item usually has. */
export function moreSockets({ kind, sockets }: ItemLines): { rune_sockets?: { min: number } } {
  const usual = TWO_PLACES.has(kind) ? 2 : 1
  return sockets > usual ? { rune_sockets: { min: sockets } } : {}
}
const equipment = (filters: Record<string, { min: number } | undefined>) =>
  Object.keys(filters).length > 0
    ? { equipment_filters: { filters: filters as Record<string, { min: number }> } }
    : {}

/** From this item level on, the same mods may come. Never a most: a higher one may have them too. Of what
 *  nobody wears it changes nothing. */
function levelFrom({ itemLevel, itemClass }: ItemLines): { ilvl?: { min: number } } {
  const from = ITEM_LEVELS.findLast((one) => one <= (itemLevel ?? 0))
  return from === undefined || SEARCHED_UNWORN.includes(itemClass) ? {} : { ilvl: { min: from } }
}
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
  share: number = LEAST[step].mod,
  isAnyWand = false
): Searched & Pick<ValueSearch, 'byBase' | 'ofBase' | 'isPartial' | 'isTrio'> {
  const isUnworn = SEARCHED_UNWORN.includes(item.itemClass)
  const isResistance = (line: string): boolean => !isUnworn && resistanceIn(line) > 0
  const resistance = [...item.implicits, ...item.mods]
    .filter(isResistance)
    .reduce((sum, line) => withLine(sum, line, resistanceIn(line), item.kind), NOTHING_GIVEN)
  const { least: defences, like: likeDefences } = defencesOf(item, LEAST[step].shown)
  const hasDefences = Object.keys(defences).length > 0
  const isOnSite = (line: string): boolean => nameOnSite(readLine(line).shape, item, stats) !== null
  const header = headerSearch(item, step)
  // Whatever is not asked for of these is still compared, and then the item may be worth more.
  const isCompared = isUnworn && item.itemClass !== 'Waystones'
  const own = paidLines(item).filter((line) => !isCompared || !line.endsWith('.'))
  const lines = askedOf(
    own
      .filter((line) => !isResistance(line) || WITH_CHAOS.test(line))
      .filter((line) => !hasDefences || !isInDefences(readLine(line).shape)),
    item,
    stats,
    share,
    step === 'wider'
  )
  const { asked: mods, blind, unsaid } = lines
  const worth = RESISTANCES_WEIGHT * Math.min(1, resistance.value / RESISTANCES_TOP)
  const together: Asked = {
    worth,
    filters: [
      { id: ALL_RESISTANCES, value: { min: leastGiven(resistance, share, step === 'wider') } }
    ],
    isTop: isAtBest(resistance),
    like: likeOf(resistance, worth, [ALL_RESISTANCES], own.filter(isResistance))
  }
  const isOfOne = isUnworn || item.kind === JEWEL
  const isTablet = pieceOf(item) === 'tablet'
  // Its header is stronger than any of its lines.
  const isHeaderAlone = step === 'wider' && header.like.length > 0
  const trio = isAnyWand ? [] : wandTrio(item, mods).map(([best]) => best!)
  const paid = isHeaderAlone
    ? []
    : isTablet
      ? ofTablet(mods)
      : worthAsking(resistance.value > 0 ? [together, ...mods] : mods, hasDefences)
  const asked =
    trio.length > 0
      ? bestOf([...new Set([...trio, ...paid])].slice(0, MOST_MODS), MOST_MODS, 0)
      : paid
  const isAsked = (line: string): boolean =>
    asked.some(({ like }) => like?.keys.includes(readLine(line).shape))
  const isLeftOut = isCompared && ((isRelic(item) && item.base === null) || !own.every(isAsked))
  const hasBest = asked.some(({ isTop }) => isTop)
  const beside = step === 'usual' || step === 'wider' ? BESIDE_BEST[step] : share
  if (hasBest && share !== beside) {
    return pieceQuery(item, stats, step, beside, isAnyWand)
  }
  // One that is still to be made is bought for its base; with nothing to ask for, so is any other.
  const isToMake = item.rarity === 'Magic'
  const isPlain = asked.length + header.like.length === 0 && !hasDefences
  const category = isToMake || isPlain ? undefined : CATEGORIES.get(item.kind ?? '')
  const { type, ...ofRelic } = baseOf(item)
  const groups = stepOf(asked, step, {
    hasMore: hasDefences,
    isOfOne,
    ...(isTablet && { coreOf: TABLET_CORE })
  })
  // What was let go of the three only has to be there.
  const loose = trio.length > 0 ? wandTrio(item, askedOf(own, item, stats, HALF, true).asked) : []
  return {
    byBase: isPlain,
    ...(trio.length > 0 && { isTrio: true }),
    unsaid,
    blind: blind || (isUnworn && hasUnknownLine(item, isOnSite)),
    ...(isPlain && isUnworn && { ofBase: true }),
    ...(isLeftOut && { isPartial: true }),
    ...((!isPlain || isCompared) && {
      like: [
        ...likeDefences,
        ...header.like,
        ...(resistance.value > 0 && !isUnworn ? [together.like!] : []),
        ...partsOf(lines)
      ]
    }),
    query: {
      status: { option: 'securable' },
      ...(category === undefined && type && { type }),
      stats: [...groups, ...alsoOf(groups, loose), ...usesLeft(item, stats)],
      filters: {
        type_filters: {
          filters: {
            ...(category === undefined ? ofRelic : { category: { option: category } }),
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
  // Its base is read out of a name; that the site has relics apart was seen.
  const unsure = isRelic(item) && item.base !== null && ({ mayBeUnknown: true } as const)
  if (item.unidentified) {
    return {
      byBase: true,
      blind: false,
      isOwn: false,
      ofBase: true,
      ...unsure,
      query: baseQuery(item, stats)
    }
  }
  if (item.rarity === 'Normal') {
    return {
      ...plainSearch(item, stats),
      ...unsure,
      ...(isRelic(item) && item.base === null && { ofBase: true })
    }
  }
  const category = CATEGORIES.get(item.kind ?? '')
  const isWeapon = category?.startsWith('weapon.') && item.damagePerSecond !== null
  const search = (step: SearchStep) =>
    category && isWeapon
      ? { byBase: false, ...weaponQuery(item, category, stats, step) }
      : pieceQuery(item, stats, step)
  const usual: Searched & Partial<ValueSearch> & Pick<ValueSearch, 'byBase'> = search('usual')
  const wider = search('wider').query
  const rare = rareLineSearch(item, usual.query, wider, stats)
  const shield = withShield(item, usual.query)
  const looser = SEARCHED_UNWORN.includes(item.itemClass)
    ? { looser: baseQuery(item, stats), isLooserOfBase: true as const }
    : { looser: search('looser').query }
  return {
    ...usual,
    ...unsure,
    ...(usual.blind && { isUnread: true }),
    isOwn: !usual.byBase,
    ...(rare && { rare }),
    ...(shield && { shield }),
    ...(usual.isTrio && {
      anyWand: pieceQuery(item, stats, 'wider', LEAST.wider.mod, true).query
    }),
    ...(!usual.byBase && {
      wider,
      closer: { ...looser, tighter: search('tighter').query }
    })
  }
}
