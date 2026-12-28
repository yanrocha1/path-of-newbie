import { shownAmount, type InCoin } from '../prices'
import type { TrustReason } from '../trade/trust'
import type { CopiedItemCard } from './copied-item'

/** What the value found for a copied item says of selling it. `unknown`: there is no value, so only its
 *  modifiers say something. `looking`: it may still come, and nothing is said before it does. */
export type ItemSale = 'sell' | 'may-sell' | 'leave' | 'looking' | 'unknown'

export const ITEM_SALES: readonly ItemSale[] = ['sell', 'may-sell', 'leave', 'looking', 'unknown']

/** In exalted. */
const LEAST_TO_SELL = 1

/** Of a value like these, that it is low says nothing of the item. */
const UNSURE_LOW: readonly TrustReason[] = ['few-sellers', 'odd-coin', 'no-rate', 'unknown-mod']

type Valued = Pick<CopiedItemCard, 'price' | 'worth' | 'asksWorth'> &
  Partial<Pick<CopiedItemCard, 'missed'>>

/** The least that is asked, in exalted; null when the app has no rate to tell it by. */
function leastAsked({ price, worth }: Valued): { least: number | null; isSure: boolean } | null {
  const inExalted = (amount: number, currency: string): number | null =>
    // Without today's rates, a whole divine is still more than one exalted; of the rest nothing is known.
    currency === 'exalted' || (currency === 'divine' && shownAmount(amount) >= LEAST_TO_SELL)
      ? amount
      : null
  const exaltedIn = (also: readonly InCoin[] = []): number | undefined =>
    also.find(({ currency }) => currency === 'exalted')?.low
  if (worth?.is === 'range') {
    const { low, currency, also, trust, glut, atLeast, why } = worth
    return {
      least: glut ? 0 : (exaltedIn(also) ?? inExalted(low, currency)),
      // The worse ones agree on a price, so it is worth that much for sure.
      isSure: trust !== 'low' || (atLeast === true && why === 'only-worse')
    }
  }
  if (price?.is !== 'price') {
    return null
  }
  // All that was copied is sold together.
  const { amount, currency, also, pile = 1, uncertain } = price
  const one = exaltedIn(also)
  return {
    least:
      amount === null ? 0 : one === undefined ? inExalted(amount * pile, currency) : one * pile,
    isSure: !uncertain
  }
}

/** Too little is known to say that it is worth nothing. */
function mayBeMore(worth: Extract<NonNullable<Valued['worth']>, { is: 'range' }>): boolean {
  const { atLeast, trust, why, glut, high, currency, also } = worth
  const most = [{ high, currency }, ...(also ?? [])].find((one) => one.currency === 'exalted')?.high
  // Far apart, the first of them says nothing: the last one still sells.
  const isWide = !glut && most !== undefined && shownAmount(most) >= LEAST_TO_SELL
  return atLeast === true || (trust === 'low' && (UNSURE_LOW.includes(why) || isWide))
}

/** The one rule of whether it is worth selling, for every place that says it. */
export function saleOf(card: Valued): ItemSale {
  const { worth, asksWorth, missed = [] } = card
  if (worth ? worth.is === 'looking' || worth.is === 'queued' : asksWorth) {
    return 'looking'
  }
  const asked = leastAsked(card)
  if (!asked) {
    return 'unknown'
  }
  const { least, isSure } = asked
  return least === null
    ? 'may-sell'
    : shownAmount(least) < LEAST_TO_SELL
      ? // It is worth more than the ones that ask so little, or may be for a line not understood.
        missed.length > 0 || (worth?.is === 'range' && mayBeMore(worth))
        ? 'may-sell'
        : 'leave'
      : isSure
        ? 'sell'
        : 'may-sell'
}
