import { isFixedUnique, type UniqueRolls } from '../../../shared/poe2/trade'
import type { PriceDesk } from '../prices/price-desk'
import { uniqueRolls } from '../trade-value'
import type { PricesAtHand } from './asking-worth'

/** What our own file of prices says of a copy. */
export function pricesAtHand(
  prices: Pick<PriceDesk, 'of' | 'ofStack' | 'forCopy'> | null
): Required<Omit<PricesAtHand, 'asksWorth'>> {
  /** Until the lists are read, every unique may be different from the next. */
  let rolls: UniqueRolls | null = null
  if (prices) {
    uniqueRolls()
      .then((read) => (rolls = read))
      .catch((error: unknown) => console.error('[poe2] the lists of uniques were not read', error))
  }
  return {
    priceOf: (name, base) => prices?.of(name, base) ?? null,
    priceOfStack: (text) => prices?.ofStack(text) ?? null,
    pricesComing: () => prices?.forCopy() ?? null,
    isFixed: (text) => rolls !== null && isFixedUnique(rolls, text)
  }
}
