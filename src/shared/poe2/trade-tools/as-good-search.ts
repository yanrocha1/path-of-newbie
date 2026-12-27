import { givenBy, type GivenId } from '../copied-item/item-gives'
import type { TradeQuery, TradeStatFilter, TradeStatGroup } from '../trade/trade-link'
import { readLine } from '../trade/trade-stats'
import { officialGem } from '../build/game-names'
import { onlyHeader, WAYSTONE_HEADER, type HeaderName } from '../trade/waystone-header'
import { ownLines } from './exact-search'
import { valueIn, type StatTexts } from './stat-texts'
import { isMade, type TradeAd } from './trade-ad'

export type AsGoodSearch =
  | { readonly query: TradeQuery }
  /** What the app cannot read in the ad, so it cannot tell what is as good. */
  | { readonly unread: readonly string[] }

type Range = { readonly min?: number; readonly max?: number }

/** The sums of the site that are surely the sum of what the lines say. */
const SUMS: Readonly<Record<string, readonly GivenId[]>> = {
  'pseudo.pseudo_total_fire_resistance': ['fire'],
  'pseudo.pseudo_total_cold_resistance': ['cold'],
  'pseudo.pseudo_total_lightning_resistance': ['lightning'],
  'pseudo.pseudo_total_chaos_resistance': ['chaos'],
  'pseudo.pseudo_total_elemental_resistance': ['fire', 'cold', 'lightning'],
  'pseudo.pseudo_total_resistance': ['fire', 'cold', 'lightning', 'chaos'],
  'pseudo.pseudo_total_strength': ['str'],
  'pseudo.pseudo_total_dexterity': ['dex'],
  'pseudo.pseudo_total_intelligence': ['int']
}
/** The number of an ad is rounded. */
const ROUNDED = 0.06
const leastFor = (value: number): number =>
  Number.isInteger(value) ? value : Math.round((value - ROUNDED) * 100) / 100

const isOf = (id: string, stat: string): boolean => {
  const [[kind, name], [own, ownName]] = [id.split('.'), stat.split('.')]
  return stat === id || (kind === 'explicit' && isMade(own!) && name === ownName)
}

/** Null for a line that has no number to compare; undefined when it was not found or not understood. */
function valueOf(id: string, ad: TradeAd, texts: StatTexts): number | null | undefined {
  const sum = SUMS[id]
  if (sum) {
    const given = givenBy(ad.lines.flatMap(({ text }) => text.split('\n')))
    return given
      .filter(({ what }) => sum.includes(what))
      .reduce((all, { amount }) => all + (amount ?? 0), 0)
  }
  const said = texts.get(id)
  // More in a line with a choice is another item, not a better one.
  if (id.includes('|') || (said !== undefined && !said.includes('#'))) {
    return null
  }
  const values = ad.lines
    .filter(({ stat }) => stat !== null && isOf(id, stat))
    .map(({ text }) => {
      const { numbers } = readLine(text)
      // The site writes "1 use" where the ad says "10 uses".
      return (
        (said === undefined ? undefined : valueIn(text, said)) ??
        (numbers.length === 1 && !/\b(?:reduced|less)\b/i.test(text) ? numbers[0] : undefined)
      )
    })
  return values.length === 0 || values.includes(undefined)
    ? undefined
    : values.reduce<number>((all, one) => all + one!, 0)
}

/** Where only the most was asked for, less is better. Null when the item could not have been found by
 *  what was asked: then its number was read wrong. */
function atLeast({ min, max }: Range, value: number): Range | null {
  if ((min !== undefined && value < min - 1) || (max !== undefined && value > max + 1)) {
    return null
  }
  if (min === undefined && max !== undefined) {
    return { max: Math.min(max, value) }
  }
  // Nobody said whether more or less of what is below zero is better.
  return min === undefined && value < 0
    ? { min: value, max: value }
    : {
        min: Math.max(min ?? -Infinity, leastFor(value)),
        ...(max !== undefined && { max })
      }
}

/** The search that found the item, asking of each line and number that was wanted at least what the item
 *  has. When nothing was asked of a piece to wear, all its own lines count. */
export function asGoodAs(query: TradeQuery, ad: TradeAd, texts: StatTexts): AsGoodSearch {
  const unread: string[] = []
  const raise = (filters: readonly TradeStatFilter[]): readonly TradeStatFilter[] => {
    const values = filters.map(({ id }) => valueOf(id, ad, texts))
    const known = values.filter((one) => typeof one === 'number')
    if (known.length === 0) {
      if (!values.includes(null)) {
        unread.push(texts.get(filters[0]!.id) ?? filters[0]!.id)
      }
      return filters
    }
    const range = atLeast(filters[0]!.value ?? {}, Math.max(...known))
    if (range === null) {
      unread.push(texts.get(filters[0]!.id) ?? filters[0]!.id)
      return filters
    }
    return filters.map((one) => ({ ...one, value: range }))
  }
  const stats = query.stats.map((group): TradeStatGroup => {
    switch (group.type) {
      case 'and':
        return { ...group, filters: group.filters.flatMap((one) => raise([one])) }
      case 'count':
        return { ...group, filters: raise(group.filters) }
      default:
        return group
    }
  })

  const { quality, runeSockets } = ad
  const own: Readonly<Record<string, number | null | undefined>> = {
    ...ad.totals,
    quality,
    rune_sockets: runeSockets,
    gem_sockets: runeSockets
  }
  let numbers = 0
  const raised = <T extends { readonly filters: Readonly<Record<string, object>> }>(
    group: T
  ): T => ({
    ...group,
    filters: Object.fromEntries(
      Object.entries(group.filters).map(([name, asked]) => {
        const { min } = asked as Range
        if (min === undefined) {
          return [name, asked]
        }
        numbers += 1
        const range = atLeast(asked as Range, own[name] ?? -Infinity)
        if (range === null) {
          unread.push(WAYSTONE_HEADER[name as HeaderName]?.label ?? name)
        }
        return [name, range ?? asked]
      })
    )
  })
  const { type_filters, equipment_filters, misc_filters, map_filters, ...others } = query.filters
  const filters: TradeQuery['filters'] = {
    ...others,
    type_filters: raised(type_filters),
    ...(equipment_filters && { equipment_filters: raised(equipment_filters) }),
    ...(misc_filters && { misc_filters: raised(misc_filters) }),
    ...(map_filters && { map_filters: raised(map_filters) })
  }
  // The level is what a gem costs: without it, the cheapest would be one of level 1.
  if (
    officialGem(ad.base) !== null &&
    query.filters.misc_filters?.filters.gem_level === undefined
  ) {
    unread.push('the level of the gem')
  }
  if (unread.length > 0) {
    return { unread }
  }
  const isAnyAsked =
    numbers > 0 ||
    query.stats.some(({ type, filters: lines }) => type !== 'not' && lines.length > 0)
  if (isAnyAsked || query.name !== undefined || officialGem(ad.base) !== null) {
    return { query: { ...query, stats, filters } }
  }
  if (ad.rarity === 'unique' && ad.name !== null) {
    const types = { ...filters.type_filters.filters, rarity: { option: 'unique' } }
    return {
      query: {
        ...query,
        name: ad.name,
        type: ad.base,
        filters: { ...filters, type_filters: { filters: types } }
      }
    }
  }
  const lines = ownLines(ad, texts)
  if (lines === null) {
    return { unread: ['one of its lines'] }
  }
  const leastOf = (all: Readonly<Record<string, number>>, but: object): Record<string, Range> =>
    Object.fromEntries(
      Object.entries(all)
        .filter(([name, value]) => !(name in but) && value > 0)
        .map(([name, value]) => [name, { min: leastFor(value) }])
    )
  const header = leastOf(onlyHeader(ad.totals), {})
  const equipment = leastOf(
    { ...ad.totals, rune_sockets: runeSockets },
    { gem_level: true, ...WAYSTONE_HEADER }
  )
  return {
    query: {
      ...query,
      type: ad.base,
      stats: [{ type: 'and', filters: lines }, ...stats],
      filters: {
        ...filters,
        ...(Object.keys(equipment).length > 0 && { equipment_filters: { filters: equipment } }),
        ...(Object.keys(header).length > 0 && { map_filters: { filters: header } }),
        type_filters: {
          filters: {
            ...filters.type_filters.filters,
            ...(ad.itemLevel !== null && lines.length === 0 && { ilvl: { min: ad.itemLevel } })
          }
        }
      }
    }
  }
}

/** Up to this much more is almost the same price. */
const ALMOST = 1.1
const DAY = 24 * 60 * 60_000
const OLD_MS = 2 * DAY

/** The one to buy among those as good, given from the cheapest on: of almost the same price, first what
 *  is bought at once and was listed lately. Null when the chosen one is not there and costs no more. */
export function cheapestOf(
  asGood: readonly TradeAd[],
  chosen: TradeAd,
  inExalted: (currency: string) => number | null,
  now: number
): TradeAd | null {
  const [low] = asGood
  if (!low) {
    return null
  }
  const costIn = (ad: TradeAd): number | null => {
    const rate = ad.currency === low.currency ? 1 : inExalted(ad.currency)
    const ofLow = ad.currency === low.currency ? 1 : inExalted(low.currency)
    return rate === null || !ofLow ? null : (ad.amount * rate) / ofLow
  }
  const own = asGood.find(({ id }) => id === chosen.id)
  const cost = costIn(own ?? chosen) ?? Infinity
  if (!own && cost <= low.amount) {
    return null
  }
  const most = Math.min(low.amount * ALMOST, cost)
  const rank = (ad: TradeAd): readonly number[] => [
    Number(!ad.instant),
    Number(ad.listedAt === null || now - ad.listedAt > OLD_MS),
    costIn(ad) ?? Infinity,
    Number(ad.id !== chosen.id),
    -(ad.listedAt ?? 0)
  ]
  const near = asGood.filter((ad) => ad === low || (costIn(ad) ?? Infinity) <= most + 1e-6)
  return near.toSorted((a, b) => {
    const [one, other] = [rank(a), rank(b)]
    const at = one.findIndex((value, index) => value !== other[index])
    return at === -1 ? 0 : one[at]! - other[at]!
  })[0]!
}
