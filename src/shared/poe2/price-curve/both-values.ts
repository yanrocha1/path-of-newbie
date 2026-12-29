import type { Listed, ListedRange } from '../trade/listed'
import type { Trust } from '../trade/trust'
import { weighedPart, type CurveValue, type NoCurveValue } from './curve'

const HOUR = 60 * 60_000
const FRESH_HOURS = 24
/** One that nobody took in this long asks too much: it never pulls a value up. */
const STALE_HOURS = 72
/** Further apart than this, one of the two is wrong and nobody can tell which. */
export const FAR_APART = 2

type Ask = { readonly asks: number; readonly hours: number | null }
/** What the search just made says, in exalted. */
export type LiveValue = {
  readonly low: number
  readonly high: number
  readonly trust: Trust
  /** Only from where it goes up. */
  readonly isLeast: boolean
  readonly ads: readonly Ask[]
}

export type BothValues = {
  /** All in exalted. */
  readonly low: number
  readonly high: number
  /** Null when the two are far apart: then there is only the range. */
  readonly middle: number | null
  readonly trust: Trust
  readonly from: 'curve' | 'live' | 'both'
  /** The dearer of the two divided by the other, when there are two. */
  readonly apart?: number
  readonly isApart: boolean
  readonly isLeast: boolean
  /** Every ad of the search has been there for days, so what sells is below them. */
  readonly isStale: boolean
}

/** The range as the desk made it, with the ads it came from. Null without the rate of its coin. */
export function liveValue(
  range: Pick<ListedRange, 'low' | 'high' | 'currency' | 'trust' | 'atLeast'>,
  listed: readonly Listed[],
  inExalted: (currency: string) => number | null,
  now: number
): LiveValue | null {
  const rate = inExalted(range.currency)
  return rate
    ? {
        low: range.low * rate,
        high: range.high * rate,
        trust: range.trust,
        isLeast: range.atLeast === true,
        ads: listed.flatMap(({ amount, currency, instant, listedAt }) => {
          const asks = amount * (inExalted(currency) ?? 0)
          return instant && asks > 0
            ? [{ asks, hours: typeof listedAt === 'number' ? (now - listedAt) / HOUR : null }]
            : []
        })
      }
    : null
}

const isStale = ({ hours }: Ask): boolean => hours !== null && hours > STALE_HOURS
const weightOf = ({ hours }: Ask): number =>
  hours === null ? 0.5 : hours < FRESH_HOURS ? 1 : hours <= STALE_HOURS ? 0.5 : 0.2

type Aged = Pick<LiveValue, 'low' | 'high'> & { readonly middle: number; readonly isStale: boolean }

/** The same range with the age of its ads in it. */
function aged({ low, high, isLeast, ads }: LiveValue): Aged {
  const isInside = ({ asks }: Ask): boolean => asks >= low * 0.999 && asks <= high * 1.001
  const inside = ads.filter(isInside)
  const recent = inside.filter((ad) => !isStale(ad))
  if (inside.length === 0) {
    return { low, high, middle: isLeast ? low : Math.sqrt(low * high), isStale: false }
  }
  // Nothing but stale ones: the cheapest of them is the most that it can be worth.
  const top = recent.length > 0 ? Math.max(...recent.map(({ asks }) => asks)) : low
  const middle = weighedPart(
    inside.map((ad) => ({ at: Math.min(ad.asks, top), weight: weightOf(ad) }))
  )
  return { low, high: top, middle: isLeast ? low : middle, isStale: recent.length === 0 }
}

const CURVE_SAYS = { good: 1, medium: 0.6, low: 0.3 } as const
const LIVE_SAYS = { high: 2, medium: 1.5, low: 0.5 } as const
/** This far from each other they still agree, and nobody is sure any more. */
const NEAR = 1.5

/** The value of the curve and that of the search, said as one. `divine` is the rate of today, in exalted:
 *  the curve is kept in divine, so an old ad follows the rates of the day. */
export function bothValues(
  curve: CurveValue | NoCurveValue,
  live: LiveValue | null,
  divine: number
): BothValues | null {
  const known = curve.is === 'value' && divine > 0 ? curve : null
  if (!live) {
    return (
      known && {
        low: known.low * divine,
        high: known.high * divine,
        middle: known.middle * divine,
        // Alone it only says about how much: no price to list the item for comes from it.
        trust: 'low',
        from: 'curve',
        isApart: false,
        isLeast: false,
        isStale: false
      }
    )
  }
  const now = aged(live)
  const alone: BothValues = {
    low: now.low,
    high: now.high,
    middle: now.middle,
    trust: now.isStale ? 'low' : live.trust,
    from: 'live',
    isApart: false,
    isLeast: live.isLeast && !now.isStale,
    isStale: now.isStale
  }
  if (!known) {
    return alone
  }
  const said = known.middle * divine
  const apart = Math.max(said / now.middle, now.middle / said)
  if (apart > FAR_APART) {
    return {
      ...alone,
      low: Math.min(now.low, known.low * divine),
      high: Math.max(now.high, known.high * divine),
      middle: null,
      trust: 'low',
      from: 'both',
      apart,
      isApart: true,
      isLeast: false
    }
  }
  const [ofCurve, ofLive] = [CURVE_SAYS[known.certainty], LIVE_SAYS[live.trust]]
  const middle = Math.exp(
    (Math.log(said) * ofCurve + Math.log(now.middle) * ofLive) / (ofCurve + ofLive)
  )
  // A floor is what worse ones ask, and what is asked and not sold is no floor: the range says both.
  return {
    ...alone,
    low: Math.min(now.low, said),
    high: Math.max(now.high, said),
    middle,
    trust: alone.trust === 'high' && apart > NEAR ? 'medium' : alone.trust,
    from: 'both',
    apart,
    isLeast: alone.isLeast && said >= now.low
  }
}
