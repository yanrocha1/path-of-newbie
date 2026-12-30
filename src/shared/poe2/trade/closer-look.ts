import type { Checked, CopiedWorth } from './copied-worth'
import { amountIn, asFloor, liftedTo } from './listed-range'
import { TRUSTS, type Trusted } from './trust'
import type { TradeQuery } from './trade-link'
import type { ValueSearch } from './value-search'

type Range = Extract<CopiedWorth, { is: 'range' }>
export type Checkable = Extract<CopiedWorth, { is: 'range' | 'none' }>

/** Two readings further from each other than this do not agree. */
const AGREE = 2
const SAME = 1.1
/** With no more than these for sale, every one of them was read already. */
const ALL_READ = 10

/** The second search of an item, for when the person asks for it: those as good as it or better and, when
 *  nothing came, worse ones, to know from where its price goes up. Null when it would find the same. */
export function closerSearch(
  { query, closer, wider, isUnread, isPartial }: ValueSearch,
  total: number
): { readonly how: Checked['how']; readonly query: TradeQuery } | null {
  // What was not understood or not asked for stays so: as good in the rest says no more than the first look did.
  if (total > 0 && (total <= ALL_READ || isUnread || isPartial)) {
    return null
  }
  const how = total === 0 ? 'looser' : 'tighter'
  const next = closer?.[how]
  // With none for sale, the app already asked for less by itself.
  const isAsked = [query, total === 0 ? wider : undefined].some(
    (one) => one && JSON.stringify(one) === JSON.stringify(next)
  )
  return next && !isAsked ? { how, query: next } : null
}

const isSurer = (one: Trusted, other: Trusted): boolean =>
  TRUSTS.indexOf(one.trust) < TRUSTS.indexOf(other.trust)

/** Those as good as the item or better make its price, and what the first look found is only from where it
 *  goes up. Null when they say nothing: one alone that asks far more is no price. */
function ofTheGood(
  first: Range,
  second: Range,
  inExalted: (currency: string) => number | null
): Range | null {
  const isFloorOfGood = second.why === 'near-best'
  const least =
    second.atLeast && !isFloorOfGood ? null : amountIn(first, second.currency, inExalted)
  if (least === null) {
    return null
  }
  // From there up, by those as good: only a higher start says something new.
  if (isFloorOfGood) {
    return second.low > least ? second : null
  }
  const apart = Math.max(second.low / least, least / second.low)
  if (second.sellers === 1 && apart > AGREE) {
    return null
  }
  // Of the item itself, so no other search changes it.
  const isBlind = first.why === 'unknown-mod'
  const isApart = !first.atLeast && apart > AGREE
  // They ask for far more than the ones nearly as good: it is worth more than those, and that is all.
  if (isApart && second.low > least) {
    return { ...first, ...asFloor(first) }
  }
  const { sale, ...rest } = { ...second, ...liftedTo(second, least) }
  const trusted: Trusted = isBlind
    ? { trust: 'low', why: 'unknown-mod' }
    : isApart
      ? { trust: 'low', why: 'spread' }
      : { trust: second.trust, why: second.why }
  return { ...rest, ...trusted, ...(sale && trusted.trust !== 'low' && { sale }) }
}

function changeOf(
  first: Range,
  now: Range,
  inExalted: (currency: string) => number | null
): Checked['change'] {
  if (first.trust !== now.trust) {
    return isSurer(now, first) ? 'surer' : 'less-sure'
  }
  const worth = ({ low, high, currency }: Range): number =>
    Math.sqrt(low * high) * (inExalted(currency) ?? 1)
  const change = worth(now) / worth(first)
  return change > SAME ? 'higher' : change < 1 / SAME ? 'lower' : 'same'
}

/** Both readings together, and what the second one changed. */
export function closerLook(
  first: Checkable,
  second: Checkable,
  how: Checked['how'],
  inExalted: (currency: string) => number | null
): Checkable {
  const { canCheck: _used, ...known } = first
  if (second.is === 'none') {
    return { ...known, checked: { how, change: 'nothing' } }
  }
  if (first.is === 'none') {
    const { canCheck: _no, sale: _sale, ...found } = second
    return {
      ...found,
      ...(found.trust !== 'low' && ({ trust: 'low', why: 'without-one' } as const)),
      checked: { how, change: second.ofBase ? 'base' : 'found' }
    }
  }
  const better = ofTheGood(first, second, inExalted)
  if (!better) {
    return { ...known, checked: { how, change: 'nothing' } }
  }
  const { canCheck: _no, ...now } = better
  return { ...now, checked: { how, change: changeOf(first, now, inExalted) } }
}
