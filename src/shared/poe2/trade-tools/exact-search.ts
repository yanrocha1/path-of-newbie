import type { TradeQuery, TradeStatFilter } from '../trade/trade-link'
import { officialGem } from '../build/game-names'
import { readLine } from '../trade/trade-stats'
import { isMade, type AdLine, type TradeAd } from './trade-ad'
import { valueIn, type StatTexts } from './stat-texts'

export type ExactLine = {
  readonly line: AdLine
  readonly filter: TradeStatFilter
  /** How well it tells this item from the others. */
  readonly separates: number
}

/** `whole` asks for who sells it, its base and its lines; of a unique, its name instead of the lines.
 *  `tight` adds its level, price, quality and sockets. `loose` keeps few lines, only those the site is
 *  sure to read as the app does. */
export type ExactStep = 'whole' | 'tight' | 'loose'

/** What comes with the base, or may be put on any item, tells little. */
const OF_THE_BASE: ReadonlySet<string> = new Set(['implicit', 'enchant', 'rune'])
const LITTLE = 0.25
/** More of them only add ways for the site to read one differently. */
const MOST_LINES = 6
const MOST_LOOSE = 3
/** The number of an ad is rounded. */
const ROUNDED = 0.06

const round = (value: number): number => Math.round(value * 100) / 100
const around = (value: number): { readonly min: number; readonly max: number } =>
  Number.isInteger(value)
    ? { min: value, max: value }
    : { min: round(value - ROUNDED), max: round(value + ROUNDED) }

/** The line as a filter with the very number the item has. Without a number that is surely read, the
 *  line only has to be there. */
function exactLine(line: AdLine, texts: StatTexts): ExactLine | null {
  const { text, kind, stat } = line
  const named = stat === null ? undefined : texts.get(stat)
  const own = named === undefined ? undefined : valueIn(text, named)
  let id = stat
  let value = own
  if (own === undefined) {
    // The number the ad brings is of another line, or it brought none.
    const { shape } = readLine(text)
    const found = [...texts].find(
      ([one, said]) =>
        one.startsWith(`${kind}.`) &&
        readLine(said).shape.replace(/ \(local\)$/, '') === shape &&
        valueIn(text, said) !== undefined
    )
    id = found?.[0] ?? (named === undefined ? stat : null)
    value = found && valueIn(text, found[1])
  }
  // Those with a choice in their number are asked for in another way.
  if (id === null || id.includes('|')) {
    return null
  }
  const steps = Math.log2(2 + (line.spread ?? Math.abs(value ?? 0)))
  return {
    line,
    filter: typeof value === 'number' ? { id, value: around(value) } : { id },
    separates: (typeof value === 'number' ? steps : LITTLE) * (OF_THE_BASE.has(kind) ? LITTLE : 1)
  }
}

/** Each line of an item, asking for at least what it has. Null when the site has no number for one of
 *  them, so nothing can be said to be as good. */
export function ownLines(ad: TradeAd, texts: StatTexts): readonly TradeStatFilter[] | null {
  const own = new Map<string, number | null>()
  for (const line of ad.lines) {
    const exact = exactLine(line, texts)
    if (!exact) {
      return null
    }
    const { id, value } = exact.filter
    const [kind, name] = id.split('.')
    // The site asks for a line as "explicit" however it was made, and two of them are one sum.
    const plain = isMade(kind!) && texts.has(`explicit.${name}`) ? `explicit.${name}` : id
    const least = value?.min
    own.set(plain, least === undefined ? (own.get(plain) ?? null) : (own.get(plain) ?? 0) + least)
  }
  return [...own].map(([id, least]) =>
    least === null
      ? { id }
      : // Nobody said whether more or less of what is below zero is better.
        { id, value: { min: round(least), ...(least < 0 && { max: round(least) }) } }
  )
}

/** The lines of an item, the ones that tell most first. */
export function exactLines(ad: TradeAd, texts: StatTexts): readonly ExactLine[] {
  const seen = new Set<string>()
  return (
    ad.lines
      // Of "Adds 4 to 8" the site compares a number that the ad does not show.
      .filter(({ text }) => readLine(text).numbers.length < 2)
      .flatMap((line) => exactLine(line, texts) ?? [])
      .toSorted((a, b) => b.separates - a.separates)
      .filter(({ filter: { id } }) => !seen.has(id) && seen.add(id))
      .slice(0, MOST_LINES)
  )
}

const isSure = ({ line, filter }: ExactLine): boolean =>
  filter.value !== undefined && !OF_THE_BASE.has(line.kind)

export function exactQuery(ad: TradeAd, lines: readonly ExactLine[], step: ExactStep): TradeQuery {
  const { itemLevel, quality, runeSockets, rarity, amount, currency, seller } = ad
  const only = (value: number) => ({ min: value, max: value })
  const isTight = step === 'tight'
  /** The site writes no rarity in the ad of a gem. */
  const isGem = officialGem(ad.base) !== null
  const isUnique = rarity === 'unique' && ad.name !== null
  // With the exact lines, the site often finds no unique at all.
  const asked =
    isUnique && seller !== null
      ? []
      : step === 'loose'
        ? lines.filter(isSure).slice(0, MOST_LOOSE)
        : lines
  const trade = {
    ...(seller !== null && { account: { input: seller } }),
    ...(isTight && { price: { ...only(amount), option: currency } })
  }
  return {
    status: { option: ad.instant ? 'securable' : 'available' },
    ...(isUnique && ad.name !== null && { name: ad.name }),
    type: ad.base,
    stats: [{ type: 'and', filters: asked.map(({ filter }) => filter) }],
    filters: {
      type_filters: {
        filters: {
          ...(isTight && !isGem && { rarity: { option: rarity } }),
          ...(isTight && itemLevel !== null && { ilvl: only(itemLevel) }),
          ...(isTight && quality !== null && { quality: only(quality) })
        }
      },
      ...(isTight && {
        misc_filters: { filters: { corrupted: { option: String(ad.corrupted) } } },
        ...(runeSockets > 0 && {
          equipment_filters: { filters: { rune_sockets: only(runeSockets) } }
        })
      }),
      ...(Object.keys(trade).length > 0 && { trade_filters: { filters: trade } })
    }
  }
}

/** The same search without who sells: the only one that may be written anywhere. */
export function withoutSeller({ filters, ...query }: TradeQuery): TradeQuery {
  const { trade_filters: trade, ...others } = filters
  const { account: _seller, ...kept } = trade?.filters ?? {}
  return {
    ...query,
    filters: {
      ...others,
      ...(Object.keys(kept).length > 0 && { trade_filters: { filters: kept } })
    }
  }
}
