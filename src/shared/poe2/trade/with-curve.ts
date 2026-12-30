import type { InCoin } from '../prices/coins'
import type { BothValues } from '../price-curve/both-values'
import type { RateOf } from './asked-range'
import type { ItemLines } from './copied-lines'
import type { CopiedWorth } from './copied-worth'
import { moreSockets } from './value-search'

const ROUNDED = 1.01
type Range = Extract<CopiedWorth, { is: 'range' }>

/** With this many people behind it the search is right, and the curve changes nothing. */
const ENOUGH_PEOPLE = 5

type Told = Pick<BothValues, 'low' | 'high' | 'from' | 'isApart' | 'isLeast' | 'isStale'>

/** The curve only knows the defence or the damage of a piece: of one with something more, what it says is too
 *  little. */
export function hasMoreThanItsNumber(item: ItemLines): boolean {
  return (
    item.fractured ||
    item.sanctified ||
    item.enchants.length > 0 ||
    Object.keys(moreSockets(item)).length > 0
  )
}

/** What the search said, held by what pieces with about the same number ask. `said` is in exalted. */
export function withCurve(
  range: Range,
  said: Told | null,
  inExalted: RateOf,
  hasMore = false
): Range {
  const rate = inExalted(range.currency)
  if (!rate || said?.from !== 'both' || range.sellers >= ENOUGH_PEOPLE) {
    return range
  }
  const ends = { low: said.low / rate, high: said.high / rate }
  if (hasMore && ends.low < range.low) {
    return range
  }
  if (range.atLeast) {
    return lowerFloor(range, said, ends)
  }
  const { sale, ...rest } = range
  const held: Range = { ...rest, ...ends, ...inOthers(range, ends) }
  if (said.isStale) {
    return { ...held, trust: 'low', why: 'old-ads', atMost: true }
  }
  return said.isApart
    ? { ...held, trust: 'low', why: 'curve-apart' }
    : { ...held, ...(sale && { sale }) }
}

/** From where it goes up is never the most it is worth: it may only begin lower. */
function lowerFloor(range: Range, said: Told, { low, high }: Pick<InCoin, 'low' | 'high'>): Range {
  // Above it, the curve says nothing that "from there up" does not.
  if (low >= range.low || high > range.high * ROUNDED) {
    return range
  }
  const { ofWorse: _worse, ...rest } = range
  const ends = { low, high: low }
  return {
    ...rest,
    ...ends,
    ...inOthers(range, ends),
    trust: 'low',
    why: said.isApart
      ? 'curve-apart'
      : said.isStale
        ? 'old-ads'
        : range.why === 'only-worse'
          ? 'few-alike'
          : range.why
  }
}

function inOthers({ also, high }: Range, ends: Pick<InCoin, 'low' | 'high'>): Pick<Range, 'also'> {
  return also
    ? {
        also: also.map((one) => {
          const by = one.high / high
          return { ...one, low: ends.low * by, high: ends.high * by }
        })
      }
    : {}
}
