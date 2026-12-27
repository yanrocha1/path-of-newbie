// The two windows the person opens and closes, as they are made.
import type { BrowserWindow } from 'electron'
import type { MiniSettings } from '../../../shared/poe2/windows/windows-state'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { createGlanceWindow } from './glance-window'
import { savedWindows } from './windows-store'
import { firstPlace, firstSecondPlace, withinReach } from './window-place'

const SECOND = { width: 1280, height: 800, minWidth: 360, minHeight: 420 }
const MINI = { width: 380, height: 340, minWidth: 300, minHeight: 270 }

export const firstMiniPlace = (): WindowRect => firstPlace(MINI)

export function createMiniWindow(mini: MiniSettings, miniBounds: WindowRect | null): BrowserWindow {
  const window = createGlanceWindow('mini', {
    ...(miniBounds ? withinReach(miniBounds) : firstMiniPlace()),
    minWidth: MINI.minWidth,
    minHeight: MINI.minHeight,
    frame: false,
    // Not in the taskbar nor in Alt+Tab: it comes and goes with its shortcut.
    type: 'toolbar',
    skipTaskbar: true,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    opacity: mini.opacity / 100
  })
  window.setAlwaysOnTop(true, 'screen-saver')
  return window
}

/** `fills`: it takes the whole monitor. */
export function createSecondWindow(appWindow: BrowserWindow | null): {
  window: BrowserWindow
  fills: boolean
} {
  const { secondBounds, secondMaximized } = savedWindows()
  const { place, fills } = secondBounds
    ? { place: withinReach(secondBounds), fills: secondMaximized }
    : firstSecondPlace(appWindow, SECOND)
  const window = createGlanceWindow('second', {
    ...place,
    minWidth: SECOND.minWidth,
    minHeight: SECOND.minHeight
  })
  return { window, fills }
}
