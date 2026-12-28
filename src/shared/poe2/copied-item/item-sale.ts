import { shownAmount, type InCoin } from '../prices'
import type { ListedRange } from '../trade/listed-range'
import type { CopiedItemCard } from './copied-item'

/** What the value found for a copied item says of selling it. `unknown`: there is no value, so only its
 *  modifiers say something. `looking`: it may still come, and nothing is said before it does. */
export type ItemSale = 'sell' | 'may-sell' | 'leave' | 'looking' | 'unknown'

export const ITEM_SALES: readonly ItemSale[] = ['sell', 'may-sell', 'leave', 'looking', 'unknown']

/** In exalted. */
const LEAST_TO_SELL = 1

type Valued = Pick<CopiedItemCard, 'price' | 'worth' | 'asksWorth'> &
  Partial<Pick<CopiedItemCard, 'missed'>> & {
    readonly head?: Pick<CopiedItemCard['head'], 'rarity'>
  }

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

/** The one rule of telling to leave it, for every way a value comes: only what is asked at once, low and to
 *  be trusted, for one just like it. What comes in piles is always the same, so its price in the file says
 *  so too; the price of the name of a unique does not. */
function isWorthLittle({ worth, price, head, missed = [] }: Valued): boolean {
  if (missed.length > 0) {
    return false
  }
  // Tens that cost next to nothing and do not sell are worth even less: their age is no doubt then.
  const isTrusted = (range: ListedRange): boolean =>
    range.trust !== 'low' || (range.glut === true && range.why === 'old-ads')
  return worth
    ? worth.is === 'range' && worth.atLeast !== true && worth.ofBase !== true && isTrusted(worth)
    : price?.is === 'price' && !price.uncertain && head !== undefined && head.rarity !== 'unique'
}

/** The one rule of whether it is worth selling, for every place that says it. */
export function saleOf(card: Valued): ItemSale {
  const { worth, asksWorth } = card
  if (worth?.is === 'bound') {
    // Nothing is said of selling it, nor by its modifiers.
    return 'looking'
  }
  if (worth ? worth.is === 'looking' || worth.is === 'queued' : asksWorth) {
    return 'looking'
  }
  const asked = leastAsked(card)
  if (!asked) {
    return 'unknown'
  }
  const { least, isSure } = asked
  if (least !== null && shownAmount(least) < LEAST_TO_SELL) {
    // A low number that is not to be trusted says nothing, and one of the name alone even less.
    return isWorthLittle(card) ? 'leave' : worth?.is === 'range' ? 'may-sell' : 'unknown'
  }
  return least !== null && isSure ? 'sell' : 'may-sell'
}
