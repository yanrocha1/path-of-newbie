import { useState } from 'react'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { chatListPlace, useWindowWidth } from '../shell/chat-width'

/** Where the list of conversations shows, and the one button that opens and closes it. */
export function useChatListPlace(): {
  place: 'beside' | 'closed' | 'over'
  shown: boolean
  toggle: () => void
  /** Leaves the conversation in sight when the list was covering it. */
  closeOver: () => void
} {
  const saved = usePoe2Preferences((state) => state.chatListOpen)
  const panelHidden = usePoe2Preferences((state) => state.panelHidden)
  const place = chatListPlace(saved, useWindowWidth(), panelHidden)
  const [over, setOver] = useState(false)
  return {
    place,
    shown: place === 'beside' || (place === 'over' && over),
    toggle: () =>
      place === 'over'
        ? setOver((open) => !open)
        : updatePreferences({ chatListOpen: place === 'closed' }),
    closeOver: () => setOver(false)
  }
}
