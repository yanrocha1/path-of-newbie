import type { AdValues } from './ad-values'
import type { TradeQuery } from './trade-link'

/** One thing that makes the price of the item, to look for in what others sell. */
export type LikePart = {
  /** Its words and the site's names of it: whichever of them the ad has. */
  readonly keys: readonly string[]
  /** Zero for a line without a number: it is there or not. */
  readonly value: number
  readonly worth: number
  /** With less than this, it is not the same line. Only of one at its best, or close to it. */
  readonly topFrom?: number
  /** The lines of the item it stands for, as the item shows them. */
  readonly says?: readonly string[]
}
export type Likeness = readonly LikePart[]

/** Measured in `pretend-sales.test.ts`: with less than this part of what the item has, it is a worse one. */
const ALIKE = 0.92
/** More of one line makes up for a little less of another, and never for a line that is not there. */
const MOST_OF_ONE = 1.15

/** Beside the one that matters most, less than this makes no price, however good it came. */
export const MATTERS = 0.5

/** Without a line that makes this much of a price, or with less than half of it, one is another item. */
const HEAVY = 1.5
const MOSTLY = 0.5
/** What makes less than this changes nothing, unless it is all there is. */
const COUNTS = 0.3

/** The search asked for this very line, so the site says it is there. */
const isAskedFor = ({ stats, filters: groups }: TradeQuery, { keys }: LikePart): boolean =>
  keys.some((key) => groups.map_filters?.filters[key] !== undefined) ||
  stats.some(({ filters }) => filters.length > 0 && filters.every(({ id }) => keys.includes(id)))

/** Whether what is for sale is clearly worse than the item in what makes the price: then its price only
 *  says what the item is worth at least. What cannot be told is not called worse. */
export function isWorse(ad: AdValues, like: Likeness, query: TradeQuery): boolean {
  let [has, wanted] = [0, 0]
  const most = Math.max(...like.map(({ worth }) => worth))
  for (const part of like.filter(({ worth }) => worth >= Math.min(COUNTS, most * MATTERS))) {
    const key = part.keys.find((one) => Object.hasOwn(ad, one))
    if (key === undefined && isAskedFor(query, part)) {
      continue
    }
    const value = key === undefined ? null : ad[key]!
    const isPriced = part.worth >= most * MATTERS
    if (isPriced && part.topFrom !== undefined && (value ?? 0) < part.topFrom) {
      return true
    }
    const share = value === null ? 0 : part.value > 0 ? value / part.value : 1
    if (share < MOSTLY && part.worth >= Math.min(HEAVY, most * MATTERS)) {
      return true
    }
    has += part.worth * Math.min(MOST_OF_ONE, Math.max(0, share))
    wanted += part.worth
  }
  return wanted > 0 && has < wanted * ALIKE
}

/** With this much of a line, it is the same line to who reads it. */
const SAME_LINE = 0.75
const hasPart = (ad: AdValues | undefined, part: LikePart, query: TradeQuery): boolean => {
  const key = ad && part.keys.find((one) => Object.hasOwn(ad, one))
  return key === undefined
    ? isAskedFor(query, part)
    : part.value <= 0 || ad![key]! >= part.value * SAME_LINE
}

export type Alike = { readonly in: number; readonly of: number }

/** In how many of the item's lines most of these are like it, and which they do not have. */
export function likenessOf(
  ads: readonly { readonly gives?: AdValues; readonly from: TradeQuery }[],
  like: Likeness
): { readonly alike: Alike; readonly lacks: readonly string[] } | null {
  const lines = like.filter(({ says = [] }) => says.length > 0)
  const of = lines.reduce((sum, { says }) => sum + says!.length, 0)
  if (ads.length === 0 || of === 0) {
    return null
  }
  const lacks = lines
    .filter(
      (part) => ads.filter(({ gives, from }) => hasPart(gives, part, from)).length * 2 < ads.length
    )
    .toSorted((a, b) => b.worth - a.worth)
    .flatMap(({ says }) => says!)
  return { alike: { in: of - lacks.length, of }, lacks }
}
