import { create } from 'zustand'
import { updatePreferences } from '../preferences/preferences-store'
import { closeSettings, openSettings } from '../settings/settings-place'

/** `updated`: by itself, once, to who comes from an older version. `asked`: from Settings. */
export const useReadyScreen = create<{
  open: 'updated' | 'asked' | null
  /** Whether to show it by itself was settled for this opening of the app. */
  isSettled: boolean
}>(() => ({ open: null, isSettled: false }))

/** Settings gives its place, and is back when the person is done. */
export function openReadyScreen(): void {
  closeSettings()
  useReadyScreen.setState({ open: 'asked' })
}

/** The person answered: it never comes by itself again. */
export function closeReadyScreen(): void {
  if (useReadyScreen.getState().open === 'asked') {
    openSettings('general')
  }
  useReadyScreen.setState({ open: null })
  updatePreferences({ readyToPlaySeen: true })
}
