import { create } from 'zustand'
import {
  NO_COPIES,
  type CopiedItemCard,
  type CopiedListState,
  type ListedCopy
} from '../../../../shared/poe2/copied-item'

/** The items copied since the app opened, in main's order, and whether the person is looking. */
export const useCopiedList = create<{ list: CopiedListState; isOpen: boolean }>(() => ({
  list: NO_COPIES,
  isOpen: false
}))

const take = (list: CopiedListState): void => useCopiedList.setState({ list })

export function watchCopiedList(): () => void {
  const { poe2CopiedList } = window.api
  const stop = poe2CopiedList.onChanged(take)
  void poe2CopiedList
    .get()
    .then(take, (error: unknown) => console.error('[poe2] the copied items did not answer', error))
  return stop
}

/** Main measures only while somebody looks: not with the window hidden either. */
export function lookAtList(): () => void {
  const tell = (isOpen: boolean): void => {
    window.api.poe2CopiedList
      .watch(isOpen)
      .catch((error: unknown) => console.error('[poe2] the copied items were not compared', error))
  }
  const seen = (): void => tell(document.visibilityState !== 'hidden')
  seen()
  document.addEventListener('visibilitychange', seen)
  return () => {
    document.removeEventListener('visibilitychange', seen)
    tell(false)
  }
}

export const openCopiedList = (): void => useCopiedList.setState({ isOpen: true })
export const closeCopiedList = (): void => useCopiedList.setState({ isOpen: false })

export function dropCopy(id: string): void {
  window.api.poe2CopiedList
    .drop(id)
    .catch((error: unknown) => console.error('[poe2] the item stayed on the list', error))
}

export function restartCopies(): void {
  window.api.poe2CopiedList
    .restart()
    .catch((error: unknown) => console.error('[poe2] the list was not emptied', error))
}

/** As a card, for what is done to one: to say it is worn, and to say its value. */
export const cardOf = ({
  id,
  head,
  text,
  missed,
  price,
  worth,
  hasOddLines,
  result
}: ListedCopy): CopiedItemCard => ({
  id,
  head,
  text,
  missed,
  result,
  ...(hasOddLines && { hasOddLines }),
  ...(price && { price }),
  ...(worth && { worth })
})
