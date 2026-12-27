import { SHOP_PLACES, type ShopPlace } from './shop-places'
import type { Marked, ShoppingList } from './shopping-list'

export const POE2_SHOPPING_CHANNELS = {
  get: 'poe2-shopping:get',
  mark: 'poe2-shopping:mark',
  changed: 'poe2-shopping:changed'
} as const

export type MarkRequest = {
  readonly place: ShopPlace
  readonly offer: string
  readonly as: Marked
}

export type Poe2ShoppingApi = {
  /** Of the build on the screens; null without a list. */
  get: () => Promise<ShoppingList | null>
  /** Gives the list as it is after it, also when the piece was no longer that one. */
  mark: (request: MarkRequest) => Promise<ShoppingList | null>
  onChanged: (callback: (list: ShoppingList | null) => void) => () => void
}

const LONGEST_ID = 100

/** A copy with only what a request has, or null. */
export function markRequest(raw: unknown): MarkRequest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null
  }
  const { place: said, offer, as, ...rest }: Partial<Record<string, unknown>> = { ...raw }
  const place = SHOP_PLACES.find((one) => one === said)
  return place &&
    typeof offer === 'string' &&
    offer.length <= LONGEST_ID &&
    (as === 'bought' || as === 'gone' || as === 'waiting') &&
    Object.keys(rest).length === 0
    ? { place, offer, as }
    : null
}
