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
}
export type Likeness = readonly LikePart[]

/** Measured in `pretend-sales.test.ts`: with less than this part of what the item has, it is a worse one. */
const ALIKE = 0.92
/** More of one line makes up for a little less of another, and never for a line that is not there. */
const MOST_OF_ONE = 1.15

/** Beside the one that matters most, less than this makes no price, however good it came. */
export const MATTERS = 0.5

/** The search asked for this very line, so the site says it is there. */
const isAskedFor = ({ stats, filters: groups }: TradeQuery, { keys }: LikePart): boolean =>
  keys.some((key) => groups.map_filters?.filters[key] !== undefined) ||
  stats.some(({ filters }) => filters.length > 0 && filters.every(({ id }) => keys.includes(id)))

/** Whether what is for sale is clearly worse than the item in what makes the price: then its price only
 *  says what the item is worth at least. What cannot be told is not called worse. */
export function isWorse(ad: AdValues, like: Likeness, query: TradeQuery): boolean {
  let [has, wanted] = [0, 0]
  const most = Math.max(...like.map(({ worth }) => worth))
  for (const part of like) {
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
    has += part.worth * Math.min(MOST_OF_ONE, Math.max(0, share))
    wanted += part.worth
  }
  return wanted > 0 && has < wanted * ALIKE
}
