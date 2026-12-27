import { adTitle, linkReceipt } from '../../../shared/poe2/trade-tools'
import type { OneItemLink } from './one-item-link'
import { priceOf } from './told-ads'

const HOW_TO_BUY =
  'The app now shows the player a button with its name and price: do not write the address. In one sentence, tell them to press it and, on the site,'

/** What the AI reads of a link that was made. `spare` is the search the item came from. */
export function toldLink(
  made: OneItemLink & { is: 'item' | 'few' | 'unchecked' },
  spare: string | null
): string {
  const { ad, link } = made
  const { amount, currency, instant } = ad
  const receipt = linkReceipt({
    opens: made.is === 'item' ? 'item' : 'few',
    link,
    title: adTitle(ad),
    amount,
    currency,
    ...(spare !== null && { spare })
  })
  const buy = `${HOW_TO_BUY} ${
    instant
      ? 'to press to travel to the hideout of who sells, where they buy it.'
      : 'to message who sells: this one is not bought at once.'
  } Good items are gone in minutes; under the button there is a small link to others like it. Then wait for the player to say that they bought it or that it was gone.`
  if (made.is === 'unchecked') {
    return `${receipt}\nThe link for ${adTitle(ad)}, for ${priceOf(ad)}, was made at once and was not checked on the site, to not keep the player waiting. Say in a few words that it was not checked. ${buy}`
  }
  const { total } = made
  if (made.is === 'item') {
    return `${receipt}\nThe link opens only ${adTitle(ad)}, for ${priceOf(ad)}${
      total > 1 ? `: ${total} for sale, all equal and at that price` : ''
    }. ${buy}`
  }
  const line = made.line === null ? '' : ` and the line "${made.line}"`
  return `${receipt}\nThe link could not leave ${adTitle(ad)} alone: ${total} items open with it. Tell the player how many, and that the right one costs ${priceOf(ad)}${line}. ${buy}`
}
