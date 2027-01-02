import { shownAmount, type InCoin, type PriceCurrency } from '../prices'
import type { ListedRange } from '../trade/listed-range'
import type { CopiedItemCard, CopiedResult } from './copied-item'
import { saleOf } from './item-sale'

/** Its value is the whole answer: the person will not wear it. */
export const isForSale = ({ answer }: CopiedResult): boolean =>
  answer === 'not-better' || answer === 'other-build'

export type AskingPrices = {
  /** To sell soon. */
  readonly quick: number
  /** To sell with time; null when it would be the same number. */
  readonly patient: number | null
  readonly currency: PriceCurrency
}

type ValueOfOne = Extract<NonNullable<CopiedItemCard['worth']>, { is: 'range' }>

/** What the value says of selling the item, for the card and for the AI alike. `above`: only worse ones
 *  came, so it begins over what the value says. `below`: nobody took them at that. `high`: there is no price to trust; listed too cheap it
 *  is gone, and too dear it can be lowered. */
export type SaleAdvice =
  | { readonly is: 'price'; readonly prices: AskingPrices }
  | { readonly is: 'above' | 'below' | 'high' | 'leave' }

export function saleAdvice(worth: ValueOfOne): SaleAdvice {
  const sale = saleOf({ worth })
  if (sale === 'leave') {
    return { is: 'leave' }
  }
  // Before the second search not even from where it goes up is known.
  if (worth.atLeast && worth.why !== 'one-search') {
    return { is: 'above' }
  }
  if (worth.atMost) {
    return { is: 'below' }
  }
  const prices = sale === 'sell' ? salePrices(worth) : null
  return prices ? { is: 'price', prices } : { is: 'high' }
}

type Asked = Pick<CopiedItemCard, 'price' | 'worth' | 'asksWorth' | 'serves' | 'result' | 'kept'>
const adviceFor = ({ serves, result, kept, worth }: Asked): SaleAdvice | null =>
  result !== null && isForSale(result) && !serves && kept?.is !== 'kept' && worth?.is === 'range'
    ? saleAdvice(worth)
    : null

/** What to list an item worth selling for, from the value the card already shows: nothing is looked for
 *  again, and it promises no sale. The two are of `listedRange`; here they become what a person types.
 *
 *  Null without a value to trust: of an uncertain one the card says "may be worth selling", and a number
 *  would hide that. */
export function askingPrices(card: Asked): AskingPrices | null {
  const advice = adviceFor(card)
  return advice?.is === 'price' ? advice.prices : null
}

/** Without a price to say, how to find it. */
export function howToAsk(card: Asked): 'above' | 'high' | null {
  const is = adviceFor(card)?.is
  return is === 'above' || is === 'high' ? is : null
}

/** Nobody lists for a part of a coin. Where the rounding would change too much, or say less than the
 *  lowest number beside it, the smallest coin says it. */
export function salePrices(
  worth: Pick<ListedRange, keyof InCoin | 'also' | 'sale'>
): AskingPrices | null {
  if (!worth.sale) {
    return null
  }
  const { low, high } = worth
  const quick = Math.max(low, worth.sale.quick)
  const isGood =
    Math.abs(rounded(quick) - quick) <= quick * MOST_ROUNDED && rounded(quick) >= shownAmount(low)
  const said: InCoin = isGood ? worth : smallestOf([worth, ...(worth.also ?? [])])
  const more = said.high / high
  const least = shownAmount(low * more)
  const soon = rounded(quick * more) < least ? Math.ceil(least) : rounded(quick * more)
  const later = rounded(worth.sale.patient * more)
  return soon >= 1
    ? { quick: soon, patient: later > soon ? later : null, currency: said.currency }
    : null
}

const MOST_ROUNDED = 0.1

/** The smaller the coin, the more of it the same value takes. */
const smallestOf = (coins: readonly InCoin[]): InCoin =>
  coins.reduce((one, other) => (other.high > one.high ? other : one))

/** With two digits, as the range beside it. */
const rounded = (amount: number): number =>
  amount >= 10 ? Number(amount.toPrecision(2)) : Math.round(amount)
