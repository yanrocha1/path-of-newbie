// The two windows the person opens and closes, as they are made.
import { screen, type BrowserWindow } from 'electron'
import { fitWindow } from '../../../shared/poe2/windows/least-size'
import type { MiniSettings } from '../../../shared/poe2/windows/windows-state'
import { isBackgroundLaunch } from '../../window/activation/foreground-activation-policy'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { createGlanceWindow } from './glance-window'
import { savedWindows } from './windows-store'
import { firstPlace, firstSecondPlace, withinReach } from './window-place'

// The least of each is the smallest where nothing in it is cut (tests/poe2-room/least-window.spec.ts).
const SECOND = { width: 1280, height: 800, minWidth: 380, minHeight: 540 }
const MINI = { width: 380, height: 340, minWidth: 320, minHeight: 320 }

/** One kept from before the least grew opens at it, and a small monitor still holds all of it. */
function atLeast(
  place: WindowRect,
  size: { minWidth: number; minHeight: number }
): WindowRect & { minWidth: number; minHeight: number } {
  const { workArea } = screen.getDisplayMatching(place)
  const minWidth = Math.min(size.minWidth, workArea.width)
  const minHeight = Math.min(size.minHeight, workArea.height)
  return {
    ...fitWindow(place, { width: minWidth, height: minHeight }, workArea),
    minWidth,
    minHeight
  }
}

/** The one that is open already. */
export function bringForward(window: BrowserWindow): void {
  if (window.isMinimized()) {
    window.restore()
  }
  if (!isBackgroundLaunch()) {
    window.focus()
  }
}

export const firstMiniPlace = (): WindowRect => firstPlace(MINI)

export function createMiniWindow(mini: MiniSettings, miniBounds: WindowRect | null): BrowserWindow {
  const window = createGlanceWindow('mini', {
    ...atLeast(miniBounds ? withinReach(miniBounds) : firstMiniPlace(), MINI),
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
  const window = createGlanceWindow('second', atLeast(place, SECOND))
  return { window, fills }
}
