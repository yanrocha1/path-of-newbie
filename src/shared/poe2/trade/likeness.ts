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
  /** Only told, when something else makes the price. */
  readonly weak?: 'nothing' | 'little' | undefined
  /** Who makes pieces buys it for this line, however little it pays by itself. */
  readonly isFractured?: true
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

/** From this up, a line or what the piece shows makes the price by itself. */
const PAYS_WELL = 3
/** Without what adds nothing to the price beside the others: all of them, when they are all so. */
export function strongOf<Part extends Pick<LikePart, 'worth' | 'weak'>>(
  all: readonly Part[],
  /** What makes a price is asked for apart from these. */
  isBeside = false
): readonly Part[] {
  const strong = all.filter(({ weak }) => weak === undefined)
  const paysWell = isBeside || strong.some(({ worth }) => worth >= PAYS_WELL)
  const left = paysWell ? strong : all.filter(({ weak }) => weak !== 'nothing')
  return left.length > 0 || isBeside ? left : all
}

/** What makes the price of it: the rest is only told. */
function comparedOf(like: Likeness): Likeness {
  const compared = strongOf(like)
  const most = Math.max(...compared.map(({ worth }) => worth))
  return compared.filter(({ worth }) => worth >= Math.min(COUNTS, most * MATTERS))
}

/** Whether what is for sale is clearly worse than the item in what makes the price: then its price only
 *  says what the item is worth at least. What cannot be told is not called worse. */
export function isWorse(ad: AdValues, like: Likeness, query: TradeQuery): boolean {
  let [has, wanted] = [0, 0]
  const compared = comparedOf(like)
  const most = Math.max(...compared.map(({ worth }) => worth))
  for (const part of compared) {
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

/** The site gives the cheapest first, so those a little worse come before the ones like the item. */
const AS_GOOD = 0.98
/** With less than this of any of them, it is one of the cheaper ones; one point less is still the same. */
const OF_EACH = 0.93
const POINTS_FROM = 8
/** What is over in one line pays for very little of what lacks in another. */
const OVER = 1.05

/** What only goes along with the rest: a few who have it too may just be asking for more. */
const ALONG_TO = 2.5
const ALONG_OF_MOST = 0.6
const goesAlong = ({ worth }: LikePart, most: number): boolean =>
  worth <= ALONG_TO && worth <= most * ALONG_OF_MOST

/** Whether it has as much as the item of all that makes the price: what it asks is what the item could ask.
 *  `but` leaves out what only goes along. */
export function isAsGood(
  ad: AdValues,
  like: Likeness,
  query: TradeQuery,
  but: 'nothing' | 'what goes along' = 'nothing'
): boolean {
  let [has, wanted] = [0, 0]
  const compared = comparedOf(like)
  const most = Math.max(...compared.map(({ worth }) => worth))
  for (const part of compared) {
    const key = part.keys.find((one) => Object.hasOwn(ad, one))
    if (but === 'what goes along' && goesAlong(part, most)) {
      continue
    }
    if (key === undefined && isAskedFor(query, part)) {
      continue
    }
    if (key === undefined) {
      return false
    }
    const value = ad[key]!
    if (
      value < Math.min(part.value * OF_EACH, part.value < POINTS_FROM ? Infinity : part.value - 1)
    ) {
      return false
    }
    has += part.worth * Math.min(OVER, part.value > 0 ? value / part.value : 1)
    wanted += part.worth
  }
  return has >= wanted * AS_GOOD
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

/** Measured in both proofs: with less than this too, nearly half of all prices would never close, and only one
 *  more of those said too low would be caught. */
const SETS_APART = 0.9
/** The lines that count and that most of the ones a price came from do not have. */
export function lackedByMost(
  priced: readonly { readonly gives?: AdValues; readonly from?: TradeQuery }[],
  like: Likeness,
  query: TradeQuery
): readonly string[] {
  const told = priced.filter(({ gives }) => gives !== undefined)
  return like
    .filter(
      ({ weak, worth, isFractured }) => isFractured || (weak !== 'nothing' && worth >= SETS_APART)
    )
    .filter(
      (part) =>
        told.length > 0 &&
        told.filter(({ gives, from }) => !hasPart(gives, part, from ?? query)).length * 2 >=
          told.length
    )
    .flatMap(({ says = [] }) => says)
}

/** What goes along and still pays a little, and this many of them without it. */
const PAYS_LITTLE = 0.5
const MOST_LACK = 0.5
/** Most of these lack something more that the item has: it is among the dearest of them. */
export function isAbove(
  ads: readonly { readonly gives?: AdValues; readonly from?: TradeQuery }[],
  like: Likeness,
  query: TradeQuery
): boolean {
  const more = like.filter(({ weak, worth }) => weak !== undefined && worth >= PAYS_LITTLE)
  const less = ads.filter(({ gives, from }) =>
    more.some((part) => !hasPart(gives, part, from ?? query))
  )
  return more.length > 0 && less.length >= ads.length * MOST_LACK
}
