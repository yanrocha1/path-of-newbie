import type { Poe2BuildItem } from '../build'
import { OWN_SLOTS, type OwnSlot } from '../live/own-pieces'

export type ShopPlace = Exclude<OwnSlot, 'Weapon 1 Swap' | 'Weapon 2 Swap'>
export const SHOP_PLACES = OWN_SLOTS.filter((slot): slot is ShopPlace => !slot.endsWith('Swap'))

export const itemKey = (item: Poe2BuildItem | undefined): string =>
  item ? JSON.stringify([item.name, item.base, item.lines]) : ''
