import { create } from 'zustand'
import type { MarkRequest, ShoppingList } from '../../../../shared/poe2/shopping'

type Shopping = {
  /** Of the build on the screens. */
  readonly list: ShoppingList | null
  /** Main answered at least once. */
  readonly isRead: boolean
  readonly failed: boolean
}

export const useShopping = create<Shopping>(() => ({ list: null, isRead: false, failed: false }))

const take = (list: ShoppingList | null): void =>
  useShopping.setState({ list, isRead: true, failed: false })

export function watchShopping(): () => void {
  const { poe2Shopping } = window.api
  const stop = poe2Shopping.onChanged(take)
  void poe2Shopping.get().then(take, (error: unknown) => {
    console.error('[poe2] the shopping list did not answer', error)
    useShopping.setState({ isRead: true })
  })
  return stop
}

/** False when it was not kept: then nothing else may go on as if it were. */
export async function markPiece(request: MarkRequest): Promise<boolean> {
  try {
    take(await window.api.poe2Shopping.mark(request))
    return true
  } catch (error) {
    console.error('[poe2] the piece was not marked', error)
    useShopping.setState({ failed: true })
    return false
  }
}
