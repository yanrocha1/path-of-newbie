import type { InCoin } from '../prices/coins'
import type { BothValues } from '../price-curve/both-values'
import type { RateOf } from './asked-range'
import type { CopiedWorth } from './copied-worth'

type Range = Extract<CopiedWorth, { is: 'range' }>

/** With this many people behind it the search is right, and the curve never pulls it down. */
const ENOUGH_PEOPLE = 5

type Told = Pick<BothValues, 'low' | 'high' | 'from' | 'isApart' | 'isLeast' | 'isStale'>

/** What the search said, held by what pieces with about the same number ask. `said` is in exalted. */
export function withCurve(range: Range, said: Told | null, inExalted: RateOf): Range {
  const rate = inExalted(range.currency)
  if (!rate || said?.from !== 'both') {
    return range
  }
  const { sale, atLeast, ofWorse, ...rest } = range
  if (range.sellers >= ENOUGH_PEOPLE && !atLeast) {
    return said.isApart ? { ...rest, trust: 'low', why: 'curve-apart' } : range
  }
  const ends = { low: said.low / rate, high: said.high / rate }
  if (atLeast && said.isLeast) {
    return range
  }
  const held: Range = {
    ...rest,
    ...ends,
    ...inOthers(range, ends)
  }
  if (said.isStale) {
    return { ...held, trust: 'low', why: 'old-ads', atMost: true }
  }
  return said.isApart
    ? { ...held, trust: 'low', why: 'curve-apart' }
    : atLeast
      ? { ...held, trust: 'low', why: range.why === 'only-worse' ? 'few-alike' : range.why }
      : {
          ...held,
          ...(ofWorse && { ofWorse }),
          ...(sale && { sale })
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
