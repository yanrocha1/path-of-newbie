import { shownAmount, type ItemPrice } from '../../../shared/poe2/prices'
import { exchangeLink, linkReceipt } from '../../../shared/poe2/trade-tools'
import { inWords } from './told-ads'

/** What comes in piles is exchanged in another page of the site, which the app never asks. */
export function toldPile(
  name: string,
  price: ItemPrice | null,
  league: string,
  now: number
): string {
  const receipt = linkReceipt({ opens: 'exchange', link: exchangeLink(league) })
  const coins =
    price?.is === 'price' && price.amount !== null
      ? [
          { amount: price.amount, currency: price.currency },
          ...(price.also ?? []).map(({ low, currency }) => ({ amount: low, currency }))
        ]
          .filter(({ amount }) => shownAmount(amount) > 0)
          .map(({ amount, currency }) => `${shownAmount(amount)} ${currency}`)
      : []
  const said =
    price?.is === 'price' && coins.length > 0
      ? `One is worth about ${coins.join(', or ')}, as read ${inWords(Math.max(0, now - price.at))} ago.`
      : 'The app has no price of today for it: say so, and give no number.'
  return `${receipt}\n${name} comes in piles, so it has no ads. ${said} The app now shows the player a button to the currency exchange of the trade site, which opens empty: tell them to choose ${name} there.`
}
