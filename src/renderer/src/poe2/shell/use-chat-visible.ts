import { useSyncExternalStore } from 'react'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useShellPlace } from './shell-place'

// The same width at which the styles show one side at a time.
const NARROW = '(max-width: 760px)'

function subscribe(changed: () => void): () => void {
  const query = window.matchMedia(NARROW)
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}

const useIsNarrow = (): boolean =>
  useSyncExternalStore(subscribe, () => window.matchMedia(NARROW).matches)

/** Whether the conversation is on the screen: a narrow window hides it behind the tabs. */
export function useChatVisible(): boolean {
  const narrow = useIsNarrow()
  const chatting = useShellPlace((state) => state.chatting)
  return chatting || !narrow
}

/** Whether the conversation and the tabs are on the screen at once. */
export function useBothSides(): boolean {
  const hidden = usePoe2Preferences((state) => state.panelHidden)
  return !useIsNarrow() && !hidden
}
