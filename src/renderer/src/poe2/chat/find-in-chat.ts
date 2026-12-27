import { useEffect } from 'react'
import { create } from 'zustand'

/** Opens the search of the conversation on the screen; null while there is none to search. */
export const useFindInChat = create<{ open: (() => void) | null }>(() => ({ open: null }))

/** For the conversation itself, while it is the one on the screen. */
export function useOffersFind(open: (() => void) | undefined): void {
  useEffect(() => {
    if (!open) {
      return
    }
    // Without the event of the button that pressed it.
    const mine = (): void => open()
    useFindInChat.setState({ open: mine })
    return () => {
      if (useFindInChat.getState().open === mine) {
        useFindInChat.setState({ open: null })
      }
    }
  }, [open])
}
