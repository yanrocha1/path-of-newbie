import { applyUIZoom } from '@/app-shell/chrome/ui-zoom'
import { resetPreferences } from '../preferences/preferences-store'
import { forgetMe } from './forget-me'

/** 0 is 100%. Kept apart from the app's own choices, because the window opens with it. */
export function setAppSize(level: number): void {
  applyUIZoom(level)
  void window.api.ui.set({ uiZoomLevel: level })
}

/** The profile goes too, so it ends the conversations that carry it, as "forget me" does. False when
 *  a copy of it may have stayed. */
export function resetSettings(): Promise<boolean> {
  resetPreferences()
  setAppSize(0)
  void window.api.poe2AiAccess.setNewChatMode('ask')
  return forgetMe()
}
