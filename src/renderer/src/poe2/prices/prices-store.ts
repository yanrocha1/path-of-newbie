import { create } from 'zustand'
import type { Prices } from '../../../../shared/poe2/prices'

/** What main has of the prices of uniques. */
export const usePrices = create<{ prices: Prices }>(() => ({ prices: { is: 'off' } }))

const take = (prices: Prices): void => usePrices.setState({ prices })

export function watchPrices(): () => void {
  const { poe2Prices } = window.api
  const stop = poe2Prices.onChanged(take)
  void poe2Prices
    .get()
    .then(take, (error: unknown) => console.error('[poe2] the prices did not answer', error))
  return stop
}
