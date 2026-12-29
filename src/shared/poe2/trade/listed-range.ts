import { inCoins, type AskedIn, type InCoin } from '../prices/coins'
import { PRICE_CURRENCIES, type PriceCurrency } from '../prices/price-file'
import type { AdValues } from './ad-values'
import { isWorse, likenessOf, type Alike, type Likeness } from './likeness'
import type { NotCompared } from './not-compared'
import type { TradeQuery } from './trade-link'
import { ENOUGH_ALIKE, trustOf, type Trusted } from './trust'

/** One thing for sale, as the site answers it, without anything that says who sells it. */
export type Listed = {
  readonly amount: number
  /** The site's own short name, as "exalted" or "alch". */
  readonly currency: string
  /** Bought at once, without meeting who sells. */
  readonly instant: boolean
  /** Only tells one person from another while the ads are counted; it never turns back into a name and
   *  goes nowhere else. Null when the site did not say. */
  readonly seller?: string | null
  /** In ms. */
  readonly listedAt?: number | null
  /** What it gives, to compare with the item. Absent when the site did not say. */
  readonly gives?: AdValues
  /** Which search found it, when more than one was made. */
  readonly from?: TradeQuery
}

/** In the main coin. */
export type ListedRange = InCoin &
  Trusted & {
    /** The same in the other coins, of those the app knows today's rate. */
    readonly also?: readonly InCoin[]
    /** How many different people it was read from. */
    readonly sellers: number
    /** What to list it for, to sell soon and with time, in the main coin. Absent when it is not to be
     *  trusted, and in what older versions kept. */
    readonly sale?: { readonly quick: number; readonly patient: number }
    /** Only worse ones came: the item is worth at least this, and nobody knows how much more. Then the
     *  two ends are the same. */
    readonly atLeast?: true
    /** Tens like it or better cost next to nothing: whatever it is, it is not worth the time. */
    readonly glut?: true
    /** In how many of the item's lines most of those it was read from are like it. */
    readonly alike?: Alike
    /** What the item has and most of those do not, or nobody can tell. */
    readonly lacks?: readonly NotCompared[]
    /** What the ones most like it ask, dearer than those the price came from. */
    readonly closest?: { readonly low: number; readonly high: number }
  }

/** What is known of the search the ads came from. */
export type AboutListed = {
  readonly total?: number
  readonly now?: number
  readonly isBlind?: boolean
  /** What the item shows was not all understood, so what is found is only the least it is worth. */
  readonly isUnread?: boolean
  readonly hasOldRates?: boolean
  /** With mods of its own. */
  readonly isOwn?: boolean
  readonly isUnique?: boolean
  /** What makes the price of the item, and what was asked of the site. */
  readonly like?: Likeness | undefined
  readonly query?: TradeQuery
  /** Its lines that were not asked for nor compared. */
  readonly unsaid?: readonly string[] | undefined
  /** What else sets it apart: then what is found is only the least it is worth. */
  readonly apart?: readonly NotCompared[] | undefined
}

export const FEW = 3
/** From one to the next that asks nearly the same. */
const NEAR = 1.35
const NEAR_OF_FEW = 1.5
/** So many people near each other make a price; an old ad counts as half of one. */
const TOGETHER = 3
const TOGETHER_OF_FEW = 2
const MANY_SELLERS = 5
/** The range goes from the first that counts to the fourth, and not to one out of line. */
const MOST_IN_RANGE = 4
const IN_LINE = 1.5
const OLD_MS = 48 * 60 * 60_000
/** Of the first five, in a coin few people use, with this many for sale. */
const FIRST = 5
const MOSTLY_ODD = 3
const MANY_FOR_SALE = 20
const NEXT_TO_NOTHING = 1

/** With the last of them this far, the cheapest are of who was in a hurry, or worse than the item. */
const FAR = 2
/** This far above two that may be bait, what is asked is said beside them. */
const FAR_FROM_TWO = 5

type Ask = {
  readonly asks: number
  readonly currency: string
  readonly instant: boolean
  readonly seller: string | null
  readonly isOld: boolean
}
type RateOf = (currency: string) => number | null

function comparable(listed: readonly Listed[], rateOf: RateOf, now: number): readonly Ask[] {
  return listed.flatMap(({ amount, currency, instant, seller = null, listedAt }) => {
    const asks = amount * (rateOf(currency) ?? 0)
    const isOld = typeof listedAt === 'number' && now - listedAt > OLD_MS
    return Number.isFinite(asks) && asks > 0 ? [{ asks, currency, instant, seller, isOld }] : []
  })
}

function askedIn(ads: readonly { readonly currency: string }[]): AskedIn {
  const many = (one: PriceCurrency): number => ads.filter(({ currency }) => currency === one).length
  return { exalted: many('exalted'), chaos: many('chaos'), divine: many('divine') }
}

/** Without today's rates nothing can be converted, so only the currency most of them ask in counts. */
function mostAsked(listed: readonly Listed[]): PriceCurrency {
  const many = askedIn(listed)
  return (['exalted', 'chaos', 'divine'] as const).toSorted((a, b) => many[b] - many[a])[0]!
}

/** The cheapest of each person, the cheapest first: sorted again, for the site's rates are others. */
function oneOfEach(ads: readonly Ask[]): readonly Ask[] {
  const seen = new Set<string>()
  return ads
    .toSorted((a, b) => a.asks - b.asks)
    .filter(({ seller }) => seller === null || (!seen.has(seller) && seen.add(seller)))
}

/** How many ask about as much as this one, the ones after it far above; all count when nobody is far. */
function peopleFrom(ads: readonly Ask[], from: number): number {
  const beyond = ads.findIndex(({ asks }) => asks > ads[from]!.asks * FAR)
  return beyond === -1 ? Infinity : beyond - from
}

/** Where the price begins: the first ad with enough others near it. One or two far below the rest may be
 *  bait, a mistake or a bargain. Zero when nobody is near anybody. */
function whereItBegins(ads: readonly Ask[], total: number): number {
  const isScarce = total < ENOUGH_ALIKE
  const nearby = isScarce ? NEAR_OF_FEW : NEAR
  const usual = ads.length >= MANY_SELLERS && !isScarce ? TOGETHER : TOGETHER_OF_FEW
  const firstWith = (enough: number, ofOld: number, after = 0): number =>
    ads.findIndex(({ asks }, from) => {
      const near = ads.slice(from).filter((one) => one.asks <= asks * nearby)
      return (
        from >= after && near.reduce((sum, { isOld }) => sum + (isOld ? ofOld : 1), 0) >= enough
      )
    })
  // Old ads that agree still say more than one alone below them.
  const first = [firstWith(usual, 0.5), firstWith(usual, 1), 0].find((at) => at >= 0)!
  const people = peopleFrom(ads, first)
  if (people >= TOGETHER) {
    return first
  }
  const next = firstWith(TOGETHER_OF_FEW, 1, first + people)
  // Most of the ones above must agree: each asking more than the one before is no other price.
  const above = ads.length - first - people
  return next >= 0 && Math.min(peopleFrom(ads, next), ads.length - next) > above / 2 ? next : first
}

/** What people ask, from where a few of them agree. Null when nothing has a price that can be compared.
 *  `inExalted` says what one of a currency is worth, and null for one it does not know.
 *
 *  What is worse than the item never makes its price: it only says from where it goes up. */
export function listedRange(
  listed: readonly Listed[],
  inExalted: RateOf,
  about: AboutListed = {}
): ListedRange | null {
  // Who has to be met may never answer, so bait lives there. The search leaves them out already.
  const atOnce = listed.filter(({ instant }) => instant)
  const found = foundRange(atOnce, inExalted, about)
  if (!found) {
    return null
  }
  const { range, of, most } = found
  const { apart = [], unsaid = [], like = [], query } = about
  const likeness =
    query &&
    likenessOf(
      of.map(({ gives, from = query }) => ({ from, ...(gives && { gives }) })),
      like
    )
  const lacks: readonly NotCompared[] = [
    ...unsaid.map((text) => ({ is: 'line', text }) as const),
    ...apart,
    ...(likeness?.lacks ?? []).map((text) => ({ is: 'line', text }) as const)
  ]
  const said =
    range.atLeast || (!about.isUnread && apart.length === 0)
      ? range
      : about.isUnread
        ? asFloor(range)
        : setApart(range, most, range.sellers >= MANY_SELLERS && (about.total ?? 0) >= ENOUGH_ALIKE)
  return {
    ...said,
    ...(likeness && {
      alike: { in: likeness.alike.in, of: likeness.alike.of + unsaid.length }
    }),
    ...(lacks.length > 0 && { lacks })
  }
}

/** Those as good in all that can be asked for, of an item with something more: from where they begin, or
 *  what two in three of them ask when the first ones are few. */
function setApart(range: ListedRange, most: number, isMany: boolean): ListedRange {
  const { low, also } = range
  const start = {
    ...asFloor(range),
    low,
    high: low,
    ...(also && { also: also.map((one) => ({ ...one, high: one.low })) })
  }
  return {
    ...(isMany ? liftedTo(start, Math.min(most, low * FAR)) : start),
    trust: 'low',
    why: range.trust === 'low' ? range.why : 'set-apart'
  }
}

/** Whose price it is, and what two in three of them ask at least. */
type FoundRange = {
  readonly range: ListedRange
  readonly of: readonly Listed[]
  readonly most: number
}

function foundRange(
  listed: readonly Listed[],
  inExalted: RateOf,
  about: AboutListed
): FoundRange | null {
  const { like, query, total = listed.length } = about
  const worse =
    like && query
      ? listed.filter(({ gives, from }) => gives && isWorse(gives, like, from ?? query))
      : []
  if (worse.length === 0) {
    const all = rangeOf(listed, inExalted, about)
    return all && { ...all, of: listed }
  }
  const isOneOf = new Set(worse)
  const alike = listed.filter((one) => !isOneOf.has(one))
  const floor = rangeOf(worse, inExalted, about)
  const ofWorse = floor && { range: asFloor(floor.range), of: worse, most: floor.most }
  const good = rangeOf(alike, inExalted, {
    ...about,
    // Of all that are for sale, as many are as good as of those that were read.
    total: Math.round((total * alike.length) / listed.length)
  })
  if (!floor || !good) {
    return good ? { ...good, of: alike } : ofWorse
  }
  const { range, isAgreed, most } = good
  const least = amountIn(floor.range, range.currency, inExalted)
  // In two coins, and without the rate of one of them, nothing can be told of how far they are.
  if (least === null) {
    return isAgreed ? { range, of: alike, most } : ofWorse
  }
  // One alone that asks far more than the worse ones says nothing yet, nor do two that do not agree.
  return !isAgreed && range.low > least * FAR
    ? ofWorse
    : {
        // One alone is no price either.
        range: liftedTo(range.sellers < TOGETHER_OF_FEW ? asFloor(range) : range, least),
        of: alike,
        most
      }
}

/** Where a range begins, in another coin; null without the rate of one of the two. */
export function amountIn(
  { low, currency }: InCoin,
  wanted: PriceCurrency,
  inExalted: RateOf
): number | null {
  if (currency === wanted) {
    return low
  }
  const [one, other] = [inExalted(currency), inExalted(wanted)]
  return one && other ? (low * one) / other : null
}

/** The price of the worse ones, as the least the item is worth. Far above the first of them it would only
 *  be the hope of who sells one. */
export function asFloor(range: ListedRange): ListedRange {
  // That tens of worse ones cost nothing says nothing of a better one.
  const { sale: _none, glut: _worse, also, why, trust, ...rest } = range
  const from = ({ low, high }: Pick<InCoin, 'low' | 'high'>): number =>
    Math.min(high, low * IN_LINE)
  // Of the item itself, so the ones for sale change nothing in it.
  const isBlind = why === 'unknown-mod'
  return {
    ...rest,
    low: from(range),
    high: from(range),
    trust: 'low',
    why: isBlind || trust === 'low' ? why : 'only-worse',
    atLeast: true,
    ...(also && { also: also.map((one) => ({ ...one, low: from(one), high: from(one) })) })
  }
}

/** Nothing of a price goes below what the worse ones already ask. */
export function liftedTo(range: ListedRange, least: number): ListedRange {
  const { low, high, also, sale } = range
  if (least <= low) {
    return range
  }
  const up = (amount: number, by = 1): number => Math.max(amount, least * by)
  return {
    ...range,
    low: up(low),
    high: up(high),
    ...(also && {
      also: also.map((one) => {
        const by = one.high / high
        return { ...one, low: up(one.low, by), high: up(one.high, by) }
      })
    }),
    ...(sale && { sale: { quick: up(sale.quick), patient: up(sale.patient) } })
  }
}

function rangeOf(
  listed: readonly Listed[],
  inExalted: RateOf,
  about: AboutListed
): { readonly range: ListedRange; readonly isAgreed: boolean; readonly most: number } | null {
  const { total = listed.length, now = Date.now() } = about
  const divine = inExalted('divine')
  const only = divine === null ? mostAsked(listed) : null
  const rateOf: RateOf = (currency) =>
    only === null ? inExalted(currency) : currency === only ? 1 : null
  const known = comparable(listed, rateOf, now)
  const ads = oneOfEach(known)
  if (ads.length === 0) {
    return null
  }
  const begins = whereItBegins(ads, total)
  const [first, ...rest] = ads.slice(begins) as [Ask, ...Ask[]]
  const low = first.asks
  const inRange = [first]
  const isTwo = peopleFrom(ads, begins) < TOGETHER
  // Two that may be bait: the ones above say the rest, but not one alone, whose number is no price.
  const isDoubted = isTwo && rest.length > TOGETHER_OF_FEW
  for (const one of rest.slice(0, MOST_IN_RANGE - 1)) {
    // With nobody near, what the next ones ask is all there is to say.
    const isEnough =
      inRange.length >= FEW ||
      (inRange.length === 2 && !(isDoubted && one.asks > low * FAR_FROM_TWO))
    if (isEnough && one.asks > inRange.at(-1)!.asks * IN_LINE) {
      break
    }
    inRange.push(one)
  }
  const high = inRange.at(-1)!.asks
  const middle = ads[Math.floor((begins + ads.length) / 2)]!.asks
  const third = Math.max(low, ads[Math.floor((ads.length - 1) / 3)]!.asks)
  const rates = { exalted: rateOf('exalted'), chaos: rateOf('chaos'), divine: rateOf('divine') }
  const said = inCoins({ low, high }, rates, askedIn(inRange))
  if (!said) {
    return null
  }
  const near = ads.slice(begins).filter(({ asks }) => asks <= low * IN_LINE)
  const old = inRange.filter(({ isOld }) => isOld).length / inRange.length
  const cheapest = listed.slice(0, FEW)
  const isOddCoin = ({ currency }: Listed): boolean =>
    !PRICE_CURRENCIES.some((one) => one === currency)
  const isOdd =
    total >= MANY_FOR_SALE && listed.slice(0, FIRST).filter(isOddCoin).length >= MOSTLY_ODD
  const trusted = trustOf({
    sellers: ads.length,
    near: near.length,
    below: begins,
    isTwo,
    width: high / low,
    reach: ads.at(-1)!.asks / low,
    middle: middle / low,
    total,
    old,
    isOdd,
    // The site gives the cheapest first: one of those that cannot be compared could change the answer.
    isPartial: comparable(cheapest, rateOf, now).length < cheapest.length,
    isBlind: about.isBlind === true,
    hasOldRates:
      about.hasOldRates === true && inRange.some(({ currency }) => currency !== said.currency),
    isOwn: about.isOwn === true,
    isDearRare: about.isOwn === true && said.currency === 'divine'
  })
  const inMain = said.low / low
  // Of a unique the cheapest have the worst numbers, so the first of them is no price for a better one.
  const isMiddle = about.isUnique === true || ads.at(-1)!.asks > low * FAR
  const quick = isMiddle ? Math.sqrt(low * high) : low
  // Made-up prices never say that it is worth nothing, nor do several that cannot be compared.
  const isGlut =
    only === null &&
    !isOdd &&
    listed.length - known.length <= 1 &&
    total >= MANY_FOR_SALE &&
    ads.length >= FEW &&
    ads.at(-1)!.asks <= NEXT_TO_NOTHING
  const range: ListedRange = {
    ...said,
    ...trusted,
    sellers: ads.length,
    ...(trusted.trust !== 'low' && {
      sale: { quick: quick * inMain, patient: high * inMain }
    }),
    ...(isGlut && { glut: true })
  }
  return { range, isAgreed: near.length > 1, most: third * inMain }
}

/** From the first that counts to the dearest of those that were read, in the same coin as another range. */
export function reachOf(
  listed: readonly Listed[],
  inExalted: RateOf,
  currency: PriceCurrency
): { readonly low: number; readonly high: number } | null {
  const rate = inExalted(currency)
  const found = listed.length >= FEW && rangeOf(listed, inExalted, {})
  const low = found && amountIn(found.range, currency, inExalted)
  if (!rate || !low) {
    return null
  }
  const asked = comparable(listed, inExalted, 0).map(({ asks }) => asks / rate)
  return { low, high: Math.max(low, ...asked) }
}
