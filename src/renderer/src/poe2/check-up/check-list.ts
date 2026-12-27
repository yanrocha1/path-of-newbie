import { create } from 'zustand'

const STORAGE_KEY = 'poe2.check-list.v1'

function wasOpen(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'open'
  } catch {
    return false
  }
}

/** The whole list of what is missing starts closed, and stays as the person left it. */
export const useCheckList = create<{ open: boolean }>(() => ({ open: wasOpen() }))

export function openCheckList(open: boolean): void {
  useCheckList.setState({ open })
  try {
    localStorage.setItem(STORAGE_KEY, open ? 'open' : 'closed')
  } catch (error) {
    // It stays so on the screen; only the next opening forgets it.
    console.error('[poe2] the list of what is missing was not remembered', error)
  }
}
