import { comparable, FAR, FAR_FROM_FEW, IN_LINE } from './asked-range'
import { asLeast } from './base-worth'
import { closerLook, type Checkable } from './closer-look'
import type { CopiedWorth } from './copied-worth'
import { amountIn, asFloor, FEW, listedRange, type AboutListed, type Listed } from './listed-range'
import { ENOUGH_ALIKE } from './trust'
import type { TradeQuery } from './trade-link'
import type { ValueSearch } from './value-search'

/** What came of one search. */
export type Answer = { readonly total: number; readonly listed: readonly Listed[] }
type RateOf = (currency: string) => number | null
type About = Pick<AboutListed, 'now' | 'hasOldRates'> & { readonly league: string }
type Range = Extract<CopiedWorth, { is: 'range' }>

/** With fewer, those that came say little. */
const FEW_FOUND = 20
/** So many, and the first of them for next to nothing: the search asked for too little. */
const TOO_MANY = 1000
const NEXT_TO_NOTHING = { divine: 0.1, exalted: 20 }
const DEAR_DIVINE = 1

export type Second = {
  /** `wider`: too few came. `rare`: the same, of an item with a line that is paid for by itself. `own`: the first left out what sets the item apart. `tighter`: far too many, for nothing. `closest`: the price is known, and what
   *  the ones most like it ask is still to be said. */
  readonly how: 'wider' | 'rare' | 'own' | 'tighter' | 'closest'
  readonly query: TradeQuery
  /** All it finds have the rare line of the item, so none asks for less than that is worth. */
  readonly isRare?: true
  /** Some it finds lack one of the three things that make the wand. */
  readonly isAnyWand?: true
}

/** What is found of one search, as it is told. Null when none of it has a price that can be compared. */
export function rangeFound(
  of: ValueSearch,
  { total, listed }: Answer,
  inExalted: RateOf,
  { league, ...about }: About
): Range | null {
  const { query, blind: isBlind, isUnread, isOwn, like, unsaid, apart } = of
  const found = listedRange(listed, inExalted, {
    ...about,
    total,
    isBlind,
    ...(isUnread && { isUnread }),
    isOwn,
    isUnique: query.name !== undefined,
    like,
    query,
    unsaid,
    apart
  })
  // One alone may ask whatever it wants for such a wand.
  const isOneAlone = of.isTrio && found?.sellers === 1
  return (
    found && {
      is: 'range',
      ...asLeast(isOneAlone ? asFloor(found) : found, of),
      total,
      at: about.now ?? Date.now(),
      league,
      search: query
    }
  )
}

/** The one search more that the app makes by itself, when the first one did not say enough. */
export function secondSearch(
  { query, wider, rare, anyWand, own, closest, closer, byBase, isUnread, isPartial }: ValueSearch,
  { total, low = null }: { readonly total: number; readonly low?: number | null },
  inExalted: RateOf
): Second | null {
  const isOther = (next: TradeQuery | undefined): next is TradeQuery =>
    next !== undefined && JSON.stringify(next) !== JSON.stringify(query)
  if (byBase) {
    return null
  }
  if (total < FEW_FOUND) {
    if (rare) {
      return isOther(rare.query) ? { ...rare, isRare: true } : null
    }
    if (total === 0 && anyWand) {
      return { how: 'wider', query: anyWand, isAnyWand: true }
    }
    return isOther(wider) ? { how: 'wider', query: wider } : null
  }
  if (own) {
    return { how: 'own', query: own.query }
  }
  if (low === null) {
    return null
  }
  const divine = inExalted('divine')
  const nothing = divine === null ? NEXT_TO_NOTHING.exalted : divine * NEXT_TO_NOTHING.divine
  // What was not understood or not asked for stays so.
  if (total >= TOO_MANY && low <= nothing && !isUnread && !isPartial && isOther(closer?.tighter)) {
    return { how: 'tighter', query: closer.tighter }
  }
  const isDear = divine !== null && low >= divine * DEAR_DIVINE
  return isDear && total >= ENOUGH_ALIKE && isOther(closest)
    ? { how: 'closest', query: closest }
    : null
}

const sameAd = ({ amount, currency, listedAt, gives }: Listed): string =>
  JSON.stringify([amount, currency, listedAt, gives])

/** The wider search finds again what the first one did. Each is compared by what its own search asked for,
 *  and each reading has its own marks for who sells. */
function together(query: TradeQuery, first: Answer, wider: TradeQuery, second: Answer): Answer {
  const left = second.listed.map((one) => ({ ...one, from: wider }))
  const own = first.listed.map((one) => ({
    ...one,
    from: query,
    ...(one.seller && { seller: `first ${one.seller}` })
  }))
  for (const one of own) {
    const at = left.findIndex((other) => sameAd(other) === sameAd(one))
    if (at !== -1) {
      left.splice(at, 1)
    }
  }
  return { total: Math.max(first.total, second.total), listed: [...own, ...left] }
}

/** Both answers together. `second` is null when the app could not ask: then nothing doubtful is told for
 *  sure. */
export function worthOfBoth(
  of: ValueSearch,
  first: Answer,
  next: Second,
  second: Answer | null,
  inExalted: RateOf,
  about: About
): Range | null {
  const alone = first.total > 0 ? rangeFound(of, first, inExalted, about) : null
  switch (next.how) {
    case 'rare':
      return aboveItsRareLine(
        alone,
        second && second.total > 0
          ? rangeFound({ ...of, query: next.query }, second, inExalted, about)
          : null,
        inExalted
      )
    case 'wider': {
      if (!second || second.total === 0) {
        return alone
      }
      const all = together(of.query, first, next.query, second)
      const range = rangeFound(of, all, inExalted, about)
      // What the person opens is where the price came from.
      return range && { ...range, ...(next.isAnyWand && asFloor(range)), search: next.query }
    }
    case 'own':
      return second && second.total > 0
        ? dearerOf(
            alone,
            ofItsOwn(of, next.query, second, inExalted, about),
            second.listed,
            inExalted
          )
        : alone
    case 'tighter': {
      if (alone && second && second.total > 0) {
        return tightened(of, alone, next, second, inExalted, about)
      }
      return alone && !alone.atLeast ? { ...alone, ...asFloor(alone) } : alone
    }
    case 'closest':
      return alone && second ? withClosest(alone, second.listed, alone.currency, inExalted) : alone
  }
}

/** Most with its rare line have nothing else of the item, so they never bring down what its equals ask. One alone
 *  that asks far more than they do, or some that do not agree, say nothing yet. */
function aboveItsRareLine(
  alone: Range | null,
  ofRare: Range | null,
  inExalted: RateOf
): Range | null {
  if (!alone || !ofRare) {
    return alone ?? ofRare
  }
  const least = amountIn(ofRare, alone.currency, inExalted)
  const isNoPrice =
    alone.scattered || (alone.sellers === 1 && least !== null && alone.low > least * FAR)
  return isNoPrice ? ofRare : alone
}

function ofItsOwn(
  of: ValueSearch,
  query: TradeQuery,
  second: Answer,
  inExalted: RateOf,
  about: About
): Range | null {
  const apart = of.apart?.filter(({ is }) => !of.own?.of.includes(is))
  return rangeFound({ ...of, query, apart }, second, inExalted, about)
}

const ROUNDED = 1.01
/** Two or three of these asked 50 divine for a chest worth 22. */
const ENOUGH_TO_RAISE = 5

/** Closer than this to the value, it says the same. */
const NEWS = 1.1

/** What each person asks, the least first. */
function askedBy(listed: readonly Listed[], rate: number, inExalted: RateOf): readonly number[] {
  const asks = new Map<unknown, number>()
  for (const one of comparable(listed, inExalted, 0).filter(({ instant }) => instant)) {
    const who = one.seller ?? one
    asks.set(who, Math.min(one.asks / rate, asks.get(who) ?? Infinity))
  }
  return [...asks.values()].toSorted((a, b) => a - b)
}

/** Both are of something the item has all of, so it is worth the dearer one, once enough people agree on it.
 *  Of fewer, what they ask is said beside the value. */
function dearerOf(
  one: Range | null,
  other: Range | null,
  listed: readonly Listed[],
  inExalted: RateOf
): Range | null {
  const least = one && other && amountIn(one, other.currency, inExalted)
  if (!one || !other || least === null || other.low < least) {
    return one ?? other
  }
  const beside = (): Range => withClosest(one, listed, other.currency, inExalted)
  if (other.sellers < ENOUGH_TO_RAISE || other.scattered) {
    return beside()
  }
  if (other.why !== 'spread') {
    return other
  }
  const rate = inExalted(other.currency)
  const asks = rate ? askedBy(listed, rate, inExalted) : []
  // From an ad that is there: where a floor begins may be a number that nobody asks.
  const together = asks.find(
    (ask) =>
      ask * ROUNDED >= other.low &&
      asks.filter((next) => next >= ask && next <= ask * IN_LINE).length >= ENOUGH_TO_RAISE
  )
  if (together === undefined) {
    return beside()
  }
  // Further below than this it is bait, also when they are three.
  const cheaper = asks.filter((ask) => ask * IN_LINE <= together && ask * FAR_FROM_FEW >= together)
  if (cheaper.length >= FEW) {
    return cheaper[0]! * ROUNDED >= least ? beginningAt(other, cheaper[0]!) : beside()
  }
  // That the ones after them ask far more is no news of those that ask about the same.
  const isFirst = !asks.some((ask) => ask * ROUNDED >= other.low && ask < together)
  return isFirst ? other : beside()
}

/** The same, only from so much up: the ones that ask less than others who agree are of the item too. */
function beginningAt(range: Range, low: number): Range {
  const { sale: _sale, glut: _glut, ofWorse: _worse, also, ...rest } = range
  return {
    ...rest,
    low,
    high: low,
    trust: 'low',
    why: 'spread',
    atLeast: true,
    ...(also && {
      also: also.map((one) => {
        const amount = (one.high / range.high) * low
        return { ...one, low: amount, high: amount }
      })
    })
  }
}

/** Beside the value, what the ones most like it ask together: neither who is alone nor who asks far more
 *  than they do. Nothing when it is no news. */
function withClosest(
  range: Range,
  listed: readonly Listed[],
  currency: Range['currency'],
  inExalted: RateOf
): Range {
  const rate = inExalted(currency)
  const least = amountIn(range, currency, inExalted)
  if (!rate || least === null) {
    return range
  }
  const most = least * (range.high / range.low)
  const asks = askedBy(listed, rate, inExalted)
  const dearer = asks.filter((ask) => ask * ROUNDED >= least)
  const low = dearer.find((ask, at) => (dearer[at + 1] ?? Infinity) <= ask * IN_LINE)
  const high = dearer.findLast((ask) => ask <= (low ?? 0) * IN_LINE)
  const isKnown = asks.filter((ask) => ask <= most * ROUNDED).length >= FEW
  return low === undefined || high === undefined || isKnown || high <= most * NEWS
    ? range
    : { ...range, closest: { low, high, ...(currency !== range.currency && { currency }) } }
}

function tightened(
  of: ValueSearch,
  alone: Range,
  { query }: Second,
  second: Answer,
  inExalted: RateOf,
  about: About
): Range {
  const good: Checkable = rangeFound({ ...of, query }, second, inExalted, about) ?? {
    is: 'none',
    search: query
  }
  const { checked, ...both } = closerLook(alone, good, 'tighter', inExalted)
  return both.is === 'range' && checked?.change !== 'nothing'
    ? both
    : alone.atLeast
      ? alone
      : { ...alone, ...asFloor(alone) }
}
