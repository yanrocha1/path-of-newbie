import { comparable, IN_LINE } from './asked-range'
import { asLeast } from './base-worth'
import { closerLook, type Checkable } from './closer-look'
import type { CopiedWorth } from './copied-worth'
import {
  amountIn,
  asFloor,
  listedRange,
  reachOf,
  type AboutListed,
  type Listed
} from './listed-range'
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
  /** `wider`: too few came. `own`: the first left out what sets the item apart. `tighter`: far too many, for nothing. `closest`: the price is known, and what
   *  the ones most like it ask is still to be said. */
  readonly how: 'wider' | 'own' | 'tighter' | 'closest'
  readonly query: TradeQuery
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
  return (
    found && {
      is: 'range',
      ...asLeast(found, of),
      total,
      at: about.now ?? Date.now(),
      league,
      search: query
    }
  )
}

/** The one search more that the app makes by itself, when the first one did not say enough. */
export function secondSearch(
  { query, wider, own, closest, closer, byBase, isUnread, isPartial }: ValueSearch,
  { total, low = null }: { readonly total: number; readonly low?: number | null },
  inExalted: RateOf
): Second | null {
  const isOther = (next: TradeQuery | undefined): next is TradeQuery =>
    next !== undefined && JSON.stringify(next) !== JSON.stringify(query)
  if (byBase) {
    return null
  }
  if (total < FEW_FOUND) {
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
    case 'wider': {
      if (!second || second.total === 0) {
        return alone
      }
      const all = together(of.query, first, next.query, second)
      const range = rangeFound(of, all, inExalted, about)
      // What the person opens is where the price came from.
      return range && { ...range, search: next.query }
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
    case 'closest': {
      const closest = alone && second && reachOf(second.listed, inExalted, alone.currency)
      return closest ? { ...alone, closest } : alone
    }
  }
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

/** What each person asks, from so much up, the least first. */
function askedFrom(low: number, listed: readonly Listed[], rate: number, inExalted: RateOf) {
  const asks = new Map<unknown, number>()
  for (const one of comparable(listed, inExalted, 0)) {
    const amount = one.asks / rate
    if (one.instant && amount * ROUNDED >= low) {
      const who = one.seller ?? one
      asks.set(who, Math.min(amount, asks.get(who) ?? Infinity))
    }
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
  const { currency } = other
  const rate = inExalted(currency)
  const near = rate
    ? askedFrom(other.low, listed, rate, inExalted).filter((asks) => asks <= other.low * IN_LINE)
    : []
  // That the ones after them ask far more is no news of those that ask about the same.
  const isAgreed =
    other.sellers >= ENOUGH_TO_RAISE &&
    !other.scattered &&
    (other.why !== 'spread' || near.length >= ENOUGH_TO_RAISE)
  if (isAgreed) {
    return other
  }
  const asked = rate ? askedFrom(least, listed, rate, inExalted) : []
  return asked.length > 1
    ? { ...one, closest: { low: asked[0]!, high: asked.at(-1)!, currency } }
    : one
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
