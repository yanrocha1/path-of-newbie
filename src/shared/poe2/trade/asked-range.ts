import { inCoins, type AskedIn } from '../prices/coins'
import { PRICE_CURRENCIES, type PriceCurrency } from '../prices/price-file'
import type { AboutListed, Listed, ListedRange } from './listed'
import { trustOf } from './trust'

export const FEW = 3
/** From one to the next that asks nearly the same. */
const NEAR = 1.25
/** More than these, each far from the next, are no bait: it is how dear such a thing goes. */
const MOST_BAIT = 2
/** So many people near each other make a price. */
const TOGETHER = 3
export const TOGETHER_OF_FEW = 2
export const MANY_SELLERS = 5
/** The range goes from the first that counts to the sixth, and not to one out of line. The ones after it
 *  count while they are still close to the first. */
const MOST_IN_RANGE = 6
const STILL_CLOSE = 1.7
/** With more than a few to go by, the very first this far below the second is who was in a hurry. */
const IN_A_HURRY = 1.15
export const IN_LINE = 1.5
const OLD_MS = 48 * 60 * 60_000
/** Of the first five, in a coin few people use, with this many for sale. */
const FIRST = 5
const MOSTLY_ODD = 3
const MANY_FOR_SALE = 20
const NEXT_TO_NOTHING = 1

/** With the last of them this far, the cheapest are of who was in a hurry, or worse than the item. */
export const FAR = 2
/** With its ends further apart than this, a range says nothing. */
const TOO_WIDE = 3
/** This far above a few that may be bait or lack something, what is asked says more than they do. */
export const FAR_FROM_FEW = 7

type Ask = {
  readonly asks: number
  readonly currency: string
  readonly instant: boolean
  readonly seller: string | null
  readonly isOld: boolean
}
export type RateOf = (currency: string) => number | null

export function comparable(listed: readonly Listed[], rateOf: RateOf, now: number): readonly Ask[] {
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

/** At 1.4 the three cheap of a real boot were left out and it went over what it sells for. */
const FAR_BELOW = 1.5
/** One or two that ask far less than the next ones, when so many of those agree: where these begin. */
function belowTheCrowd(ads: readonly Ask[]): number | null {
  for (const at of [1, 2]) {
    const [last, first] = [ads[at - 1], ads[at]]
    if (
      last &&
      first &&
      first.asks >= last.asks * FAR_BELOW &&
      ads.slice(at).filter(({ asks }) => asks <= first.asks * IN_LINE).length >= MANY_SELLERS
    ) {
      return at
    }
  }
  return null
}

/** Where the price begins: the first ad with enough others near it. One or two far below the rest may be
 *  bait, a mistake or a bargain. Zero when nobody is near anybody. */
function whereItBegins(ads: readonly Ask[]): number {
  const nearby = ads.length <= MANY_SELLERS ? IN_LINE : NEAR
  const togetherFrom = (after: number): number =>
    ads.findIndex(
      ({ asks }, from) => from >= after && (ads[from + 1]?.asks ?? Infinity) <= asks * nearby
    )
  const above = belowTheCrowd(ads)
  if (above !== null) {
    return above
  }
  // Two that ask about the same are a price. An old ad is one: at once and at that price, nobody took it.
  const alone = togetherFrom(0)
  const first = alone > MOST_BAIT ? 0 : Math.max(0, alone)
  const people = peopleFrom(ads, first)
  if (people > TOGETHER) {
    return first
  }
  const next = togetherFrom(first + people)
  // Most of the ones above must agree: each asking more than the one before is no other price.
  const others = ads.length - first - people
  const agree = next < 0 ? 0 : Math.min(peopleFrom(ads, next), ads.length - next)
  // A few are a price, unless as many or more than them agree on one several times theirs.
  const isEnough =
    people < TOGETHER_OF_FEW ||
    ((ads[next]?.asks ?? 0) > ads[first]!.asks * FAR_FROM_FEW &&
      (people < TOGETHER || agree > people))
  return agree > others / 2 && isEnough ? next : first
}

const togetherAt = (ads: readonly Ask[], at: number): boolean =>
  (ads[at + 1]?.asks ?? Infinity) <= ads[at]!.asks * IN_LINE

/** Where the first two or more ask about the same: whoever is alone below them may be bait. */
const firstTogether = (ads: readonly Ask[]): number | undefined =>
  ads.find(({ asks }, at) => (ads[at + 1]?.asks ?? Infinity) <= asks * IN_LINE)?.asks

/** What these ask together, as if all of them were as good as the item. */
export function rangeOf(
  listed: readonly Listed[],
  inExalted: RateOf,
  about: AboutListed
): {
  readonly range: ListedRange
  readonly isAgreed: boolean
  readonly most: number
} | null {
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
  const start = whereItBegins(ads)
  const isInHurry =
    peopleFrom(ads, start) > TOGETHER &&
    ads.length - start > MANY_SELLERS &&
    ads[start + 1]!.asks > ads[start]!.asks * IN_A_HURRY
  const begins = isInHurry && togetherAt(ads, start + 1) ? start + 1 : start
  const [first, ...rest] = ads.slice(begins) as [Ask, ...Ask[]]
  const low = first.asks
  const inRange = [first]
  const isTwo = peopleFrom(ads, begins) < TOGETHER
  // Two that may be bait: the ones above say the rest, but not one alone, whose number is no price.
  const isDoubted = isTwo && rest.length > TOGETHER_OF_FEW
  for (const one of rest) {
    if (inRange.length >= MOST_IN_RANGE && one.asks > low * STILL_CLOSE) {
      break
    }
    // With nobody near, what the next ones ask is all there is to say.
    const isEnough =
      inRange.length >= FEW ||
      (inRange.length === 2 &&
        one.asks > low * FAR &&
        !(isDoubted && one.asks > low * FAR_FROM_FEW))
    if (isEnough && one.asks > inRange.at(-1)!.asks * IN_LINE) {
      break
    }
    inRange.push(one)
  }
  const above = ads.slice(begins + inRange.length)
  // Two alone, and more people who agree on far more: it is worth from there up.
  const isFew =
    inRange.length === 2 &&
    above.length > 2 &&
    above[0]!.asks > low * FAR &&
    peopleFrom(above, 0) >= FEW
  const high = isFew ? above[0]!.asks : inRange.at(-1)!.asks
  const middle = ads[Math.floor((begins + ads.length) / 2)]!.asks
  const third = Math.max(low, ads[Math.floor((ads.length - 1) / 3)]!.asks)
  const rates = { exalted: rateOf('exalted'), chaos: rateOf('chaos'), divine: rateOf('divine') }
  const said = inCoins({ low, high }, rates, askedIn(inRange))
  if (!said) {
    return null
  }
  const near = ads.slice(begins).filter(({ asks }) => asks <= low * IN_LINE)
  if (isFew || high > low * TOO_WIDE) {
    const from = near.length > 1 ? low : firstTogether(ads.slice(begins))
    const said = inCoins({ low: from ?? low, high: from ?? low }, rates, askedIn(inRange))!
    return {
      range: {
        ...said,
        trust: 'low',
        why: about.isBlind ? 'unknown-mod' : 'spread',
        sellers: ads.length,
        atLeast: true,
        ...(from === undefined && { scattered: true })
      },
      isAgreed: near.length > 1,
      most: (third * said.low) / (from ?? low)
    }
  }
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
    isFirstAlone: (rest[0]?.asks ?? low) > low * NEAR,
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
  return {
    range,
    isAgreed: near.length > 1,
    most: third * inMain
  }
}
