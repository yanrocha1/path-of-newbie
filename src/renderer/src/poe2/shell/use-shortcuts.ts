import { useEffect } from 'react'
import { isAtlasOpen } from '../atlas/atlas-data'
import { useFindInChat } from '../chat/find-in-chat'
import { focusQuestion } from '../chat/focus-question'
import { openSettings, useSettingsPlace } from '../settings/settings-place'
import { showPanel, useShellPlace } from './shell-place'
import { tabsShown } from './tabs'

/** The keys the settings list. They rest while a window is open over the app. */
export function useShortcuts(): void {
  useEffect(() => {
    const press = (event: KeyboardEvent): void => {
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.isComposing) {
        return
      }
      if (useSettingsPlace.getState().open || document.querySelector('dialog[open]')) {
        return
      }
      const tab = /^[1-9]$/.test(event.key)
        ? tabsShown(isAtlasOpen())[Number(event.key) - 1]
        : undefined
      if (tab) {
        useShellPlace.setState({ tab: tab.id, view: 'tabs', chatting: false, bringing: false })
        showPanel()
      } else if (event.key === ',') {
        openSettings()
      } else if (event.key.toLowerCase() === 'l') {
        useShellPlace.setState({ chatting: true })
        focusQuestion()
      } else if (event.key.toLowerCase() === 'f') {
        // Orca's own key works only with the cursor in the conversation. A page finds in itself.
        const { open } = useFindInChat.getState()
        if (!open) {
          return
        }
        useShellPlace.setState({ chatting: true })
        requestAnimationFrame(open)
      } else {
        return
      }
      event.preventDefault()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
}
