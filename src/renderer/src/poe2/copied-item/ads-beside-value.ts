import type { CopiedItemCard, ForSale } from '../../../../shared/poe2/copied-item'
import type { InCoin } from '../../../../shared/poe2/prices'
import type { AdjustedAd } from '../../../../shared/poe2/trade'
import type { TextKey } from '../i18n/texts'
import { valueToShow } from '../prices/price-words'

/** A value is told with two digits, so this much away is still the same number. */
const ROUNDED = 1.05

type Told = InCoin & { readonly also?: readonly InCoin[] | undefined }

/** Where the value is from the ads on the screen when none of them asks about that much. Null when one does,
 *  and when one is in a coin the value was not told in: the app does not guess. */
export function valueBesideAds(
  value: Told,
  ads: readonly Pick<AdjustedAd, 'amount' | 'currency'>[]
): 'above' | 'below' | 'between' | null {
  const told = new Map<string, InCoin>(
    [value, ...(value.also ?? [])].map((one) => [one.currency, one])
  )
  const sides = ads.map(({ amount, currency }) => {
    const of = told.get(currency)
    return !of
      ? 'unknown'
      : amount * ROUNDED < of.low
        ? 'above'
        : amount > of.high * ROUNDED
          ? 'below'
          : 'at'
  })
  if (sides.length === 0 || sides.includes('at') || sides.includes('unknown')) {
    return null
  }
  return sides.every((side) => side === 'above')
    ? 'above'
    : sides.every((side) => side === 'below')
      ? 'below'
      : 'between'
}

/** Why none of the ads on the screen asks about the value over them, in the words of the app. Null when there
 *  is nothing to explain. */
export function whyNoneAtValue(
  card: Pick<CopiedItemCard, 'price' | 'worth'>,
  { ads, total }: Pick<ForSale, 'ads' | 'total'>
): TextKey | null {
  const { price, worth } = valueToShow(card)
  if (price?.is === 'price') {
    const { amount, currency, also } = price
    const isApart =
      amount !== null && valueBesideAds({ low: amount, high: amount, currency, also }, ads) !== null
    return isApart ? 'adsValueOfName' : null
  }
  const side = worth?.is === 'range' ? valueBesideAds(worth, ads) : null
  if (worth?.is !== 'range' || side === null) {
    return null
  }
  // "From" has no top and "up to" has no bottom: on that side nothing can be said of the value.
  if (worth.atLeast && side !== 'above') {
    return 'adsValueLeast'
  }
  if (worth.atMost && side !== 'below') {
    return 'adsValueMost'
  }
  switch (side) {
    case 'above':
      return total > ads.length ? 'adsValueAbove' : 'adsValueAboveAll'
    case 'below':
      return 'adsValueBelow'
    case 'between':
      return 'adsValueBetween'
  }
}
