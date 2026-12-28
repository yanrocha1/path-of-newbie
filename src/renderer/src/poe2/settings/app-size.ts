import { useEffect, useSyncExternalStore } from 'react'
import { applyUIZoom } from '@/app-shell/chrome/ui-zoom'
import { dispatchZoomLevelChanged, ZOOM_LEVEL_CHANGED_EVENT } from '@/app-shell/chrome/zoom-events'
import {
  UI_ZOOM_BASE,
  zoomLevelToPercent,
  type UIZoomDirection
} from '../../../../shared/app-lifecycle/windows/ui-zoom-level'
import { resetPreferences } from '../preferences/preferences-store'
import { forgetMe } from './forget-me'

/** Of a hundred. Past these the screens no longer fit a small laptop. */
export const APP_SIZES = { least: 70, most: 130, step: 10 } as const

const appSize = (): number => zoomLevelToPercent(window.api.ui.getZoomLevel())

/** Kept apart from the app's own choices, because the window opens with it. */
export function setAppSize(percent: number): void {
  const level = percent === 100 ? 0 : Math.log(percent / 100) / Math.log(UI_ZOOM_BASE)
  applyUIZoom(level)
  void window.api.ui.set({ uiZoomLevel: level })
  dispatchZoomLevelChanged('ui', percent)
}

export function nextAppSize(now: number, direction: UIZoomDirection): number {
  const { least, most, step } = APP_SIZES
  if (direction === 'reset') {
    return 100
  }
  // An older version could leave one between two steps.
  const next =
    direction === 'in' ? (Math.floor(now / step) + 1) * step : (Math.ceil(now / step) - 1) * step
  return Math.min(most, Math.max(least, next))
}

export const stepAppSize = (direction: UIZoomDirection): void =>
  setAppSize(nextAppSize(appSize(), direction))

function subscribe(changed: () => void): () => void {
  window.addEventListener(ZOOM_LEVEL_CHANGED_EVENT, changed)
  return () => window.removeEventListener(ZOOM_LEVEL_CHANGED_EVENT, changed)
}

export const useAppSize = (): number => useSyncExternalStore(subscribe, appSize)

const KEYS: Readonly<Record<string, UIZoomDirection>> = {
  '+': 'in',
  '=': 'in',
  '-': 'out',
  '0': 'reset'
}

/** Ctrl with +, - and 0. In the window the main process takes the keys and says which one it was. */
export function useAppSizeKeys(): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const direction = KEYS[event.key]
      if (!direction || !(event.ctrlKey || event.metaKey) || event.altKey) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      stepAppSize(direction)
    }
    window.addEventListener('keydown', onKey, true)
    const stop = window.api.ui.onTerminalZoom(stepAppSize)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      stop()
    }
  }, [])
}

/** The profile goes too, so it ends the conversations that carry it, as "forget me" does. False when
 *  a copy of it may have stayed. */
export function resetSettings(): Promise<boolean> {
  resetPreferences()
  setAppSize(100)
  void window.api.poe2AiAccess.setNewChatMode('ask')
  return forgetMe()
}
