import { useSyncExternalStore } from 'react'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { isNarrow, watchNarrow } from './narrow-window'
import { useShellPlace } from './shell-place'

const useIsNarrow = (): boolean => useSyncExternalStore(watchNarrow, isNarrow)

/** Whether the conversation is on the screen: a column in a wide window, all of a narrow one. */
export function useChatVisible(): boolean {
  const narrow = useIsNarrow()
  const chatting = useShellPlace((state) => state.chatting)
  const isOpen = usePoe2Preferences((state) => state.chatOpen)
  const bringing = useShellPlace((state) => state.bringing)
  return bringing ? false : narrow ? chatting : isOpen
}

/** Whether there is room for the tabs beside the conversation, open or not. */
export function useBothSides(): boolean {
  const hidden = usePoe2Preferences((state) => state.panelHidden)
  return !useIsNarrow() && !hidden
}
