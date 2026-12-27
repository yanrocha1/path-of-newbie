import type { Prices } from './item-price'

export const POE2_PRICES_CHANNELS = {
  get: 'poe2Prices:get',
  /** Only from main to the window. */
  changed: 'poe2Prices:changed'
} as const

export type Poe2PricesApi = {
  get: () => Promise<Prices>
  onChanged: (callback: (prices: Prices) => void) => () => void
}
