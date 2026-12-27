import { ipcRenderer } from 'electron'
import { POE2_PRICES_CHANNELS, type Prices } from '../../shared/poe2/prices'
import type { PreloadApi } from '../api-types'
import { POE2_SHOPPING_CHANNELS, type ShoppingList } from '../../shared/poe2/shopping'

export const poe2PricesApi = {
  get: () => ipcRenderer.invoke(POE2_PRICES_CHANNELS.get),
  onChanged: (callback) => {
    const listener = (_event: unknown, prices: Prices): void => callback(prices)
    ipcRenderer.on(POE2_PRICES_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_PRICES_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Prices']

export const poe2ShoppingApi = {
  get: () => ipcRenderer.invoke(POE2_SHOPPING_CHANNELS.get),
  mark: (request) => ipcRenderer.invoke(POE2_SHOPPING_CHANNELS.mark, request),
  onChanged: (callback) => {
    const listener = (_event: unknown, list: ShoppingList | null): void => callback(list)
    ipcRenderer.on(POE2_SHOPPING_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_SHOPPING_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Shopping']
