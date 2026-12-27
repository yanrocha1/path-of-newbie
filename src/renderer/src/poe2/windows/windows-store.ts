import { create } from 'zustand'
import type {
  Poe2WindowsChange,
  Poe2WindowsState
} from '../../../../shared/poe2/windows/windows-state'

/** How the second screen and the small window are, as main says. Null until it said it. */
export const useWindows = create<{ state: Poe2WindowsState | null }>(() => ({ state: null }))

/** Main sends every later change, so the answer here only matters for failing. */
export async function changeWindows(change: Poe2WindowsChange): Promise<boolean> {
  try {
    useWindows.setState({ state: await window.api.poe2Windows.change(change) })
    return true
  } catch (error) {
    console.error('[poe2] the window was not changed', error)
    return false
  }
}

export function watchWindows(): () => void {
  const stop = window.api.poe2Windows.onChanged((state) => useWindows.setState({ state }))
  // Asking also makes the shortcut start working.
  void window.api.poe2Windows.get().then(
    (state) => useWindows.setState({ state }),
    (error: unknown) => console.error('[poe2] the windows did not answer', error)
  )
  return stop
}
