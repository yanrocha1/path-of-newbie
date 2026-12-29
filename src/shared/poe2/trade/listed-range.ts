import type { InCoin } from '../prices/coins'
import type { PriceCurrency } from '../prices/price-file'
import {
  comparable,
  FAR,
  FEW,
  IN_LINE,
  rangeOf,
  TOGETHER_OF_FEW,
  TOO_WIDE,
  type RateOf
} from './asked-range'
import { isAbove, isAsGood, isWorse, lackedByMost, likenessOf } from './likeness'
import type { AboutListed, Listed, ListedRange } from './listed'
import type { NotCompared } from './not-compared'

export { FEW } from './asked-range'
export type { AboutListed, Listed, ListedRange } from './listed'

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
  const { range, of } = found
  const { apart = [], like = [], query } = about
  const compared = new Set(like.flatMap(({ says = [] }) => says))
  const unsaid = (about.unsaid ?? []).filter((line) => !compared.has(line))
  const likeness =
    query &&
    likenessOf(
      of.map(({ gives, from = query }) => ({ from, ...(gives && { gives }) })),
      like
    )
  const without = query ? lackedByMost(pricedOf(range, of, inExalted), like, query) : []
  const lacked = new Set([...without, ...(likeness?.lacks ?? [])])
  const lacks: readonly NotCompared[] = [
    ...unsaid.map((text) => ({ is: 'line', text }) as const),
    ...apart,
    ...[...lacked].map((text) => ({ is: 'line', text }) as const)
  ]
  const said =
    range.atLeast || (!about.isUnread && apart.length === 0 && without.length === 0)
      ? range
      : about.isUnread || without.length > 0
        ? asFloor(range)
        : apart.every(isBeside)
          ? besides(range, apart)
          : setApart(range)
  return {
    ...said,
    ...(likeness && {
      alike: { in: likeness.alike.in, of: likeness.alike.of + unsaid.length }
    }),
    ...(lacks.length > 0 && { lacks })
  }
}

const ROUNDED = 1.01
/** Those the number came from, and not the dearer ones read with them. */
const pricedOf = (
  { low, high, currency }: ListedRange,
  of: readonly Listed[],
  inExalted: RateOf
): readonly Listed[] =>
  of.filter((one) => {
    const asks = amountIn({ low: one.amount, currency: one.currency }, currency, inExalted)
    return asks !== null && asks * ROUNDED >= low && asks <= high * ROUNDED
  })

/** Seen in `four-pieces.json`: with these or without them, the same is asked for the same numbers. */
const isBeside = ({ is }: NotCompared): boolean =>
  is === 'fractured' || is === 'sanctified' || is === 'sockets'
/** One that is fractured may still be worth more to who goes on making it, and that is said beside. */
function besides(range: ListedRange, apart: readonly NotCompared[]): ListedRange {
  const { sale: _sale, ...rest } = range
  return apart.some(({ is }) => is === 'fractured')
    ? { ...rest, trust: 'low', why: range.trust === 'low' ? range.why : 'set-apart' }
    : range
}

/** Those as good in all that can be asked for, of an item with something more: from where they begin. */
function setApart(range: ListedRange): ListedRange {
  const { low, also } = range
  return {
    ...asFloor(range),
    low,
    high: low,
    ...(also && { also: also.map((one) => ({ ...one, high: one.low })) }),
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

const sellersOf = (listed: readonly Listed[]): number =>
  new Set(listed.map((one) => one.seller ?? one)).size

/** Seen in `four-pieces.json`: the seven with every line ask 50, 55, 80, 133 and up, and those without the
 *  Intelligence 18 to 30. It sold for 22. */
const DREAMING = 1.6

/** It is worth more than those that lack a little, and less than the few that lack nothing. */
function between(range: ListedRange, least: number): ListedRange {
  const { sale: _dreamt, low, also, ...rest } = range
  const most = Math.min(low, least * TOO_WIDE)
  return {
    ...rest,
    low: least,
    high: most,
    ...(also && {
      also: also.map((one) => ({
        ...one,
        low: (one.low * least) / low,
        high: (one.low * most) / low
      }))
    }),
    trust: 'low',
    why: 'spread'
  }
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
  const asGood =
    like && query
      ? listed.filter(({ gives, from }) => gives && isAsGood(gives, like, from ?? query))
      : []
  const sure =
    asGood.length < listed.length && sellersOf(asGood) >= FEW
      ? rangeOf(asGood, inExalted, {
          ...about,
          total: Math.round((total * asGood.length) / listed.length)
        })
      : null
  const almost =
    like && query && sure
      ? listed.filter(
          ({ gives, from }) => gives && isAsGood(gives, like, from ?? query, 'what goes along')
        )
      : []
  const without =
    sellersOf(almost) >= FEW + sellersOf(asGood)
      ? rangeOf(
          almost.filter((one) => !asGood.includes(one)),
          inExalted,
          about
        )
      : null
  if (sure?.isAgreed) {
    const least = without?.isAgreed && amountIn(without.range, sure.range.currency, inExalted)
    if (least && sure.isScattered && sure.range.low > least * DREAMING) {
      return { range: between(sure.range, least), of: almost, most: sure.most }
    }
    if (like && query && isAbove(asGood, like, query)) {
      const { low, high } = sure.range
      return { ...sure, range: liftedTo(sure.range, Math.sqrt(low * high)), of: asGood }
    }
    return { ...sure, of: asGood }
  }
  if (worse.length === 0) {
    const all = rangeOf(listed, inExalted, about)
    return all && { ...all, of: listed }
  }
  const isOneOf = new Set(worse)
  const alike = listed.filter((one) => !isOneOf.has(one))
  const floor = rangeOf(worse, inExalted, about)
  const ofWorse = floor && {
    range: { ...asFloor(floor.range), ofWorse: true as const },
    of: worse,
    most: floor.most
  }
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
  { low, currency }: { readonly low: number; readonly currency: string },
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
