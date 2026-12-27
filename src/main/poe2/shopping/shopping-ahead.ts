import { shoppingDetails } from '../../../shared/poe2/shopping/shopping-told'
import type { ShoppingDesk } from './shopping-desk'

let desk: Pick<ShoppingDesk, 'read'> | null = null

export function tellShoppingFrom(source: Pick<ShoppingDesk, 'read'>): void {
  desk = source
}

/** The list of the build on the screens, for any conversation of it to go on; null without one. */
export async function readShoppingAhead(): Promise<string | null> {
  const list = await desk?.read()
  return list ? shoppingDetails(list) : null
}
