// What every window over the game has in common: how it is made, and where the game is on the screen.
import { screen, type BrowserWindow, type BrowserWindowConstructorOptions } from 'electron'
import { areaOverGame } from '../../../shared/poe2/windows/over-place'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { createGlanceWindow, type GlanceKind } from './glance-window'

/** Nothing of it is seen but what its page draws, and it has no place in Alt+Tab. */
export function openAboveGame(
  kind: GlanceKind,
  place: WindowRect,
  options: BrowserWindowConstructorOptions = {}
): BrowserWindow {
  const window = createGlanceWindow(kind, {
    ...place,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    type: 'toolbar',
    skipTaskbar: true,
    resizable: false,
    movable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    ...options
  })
  window.setAlwaysOnTop(true, 'screen-saver')
  return window
}

/** The game's own place, in the units of the screen, and what a window may use of its monitor; of the
 *  cursor's while the game's place is unknown. */
export function areasOfGame(
  game: WindowRect | null,
  cursor: { readonly x: number; readonly y: number }
): { readonly game: WindowRect | null; readonly usable: WindowRect } {
  const place = game && screen.screenToDipRect(null, game)
  const display = place ? screen.getDisplayMatching(place) : screen.getDisplayNearestPoint(cursor)
  return { game: place, usable: areaOverGame(place, display) }
}
