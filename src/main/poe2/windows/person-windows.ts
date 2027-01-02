// The second screen, as it is made.
import { screen, type BrowserWindow } from 'electron'
import { fitWindow } from '../../../shared/poe2/windows/least-size'
import { isBackgroundLaunch } from '../../window/activation/foreground-activation-policy'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { createGlanceWindow } from './glance-window'
import { savedWindows } from './windows-store'
import { firstSecondPlace, withinReach } from './window-place'

// The least is the smallest where nothing in it is cut (tests/poe2-room/least-window.spec.ts).
const SECOND = { width: 1280, height: 800, minWidth: 380, minHeight: 540 }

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
