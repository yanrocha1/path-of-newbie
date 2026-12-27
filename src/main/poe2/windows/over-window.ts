import { screen, type BrowserWindow } from 'electron'
import type { GlanceView } from '../../../shared/poe2/windows/glance'
import { areaOverGame } from '../../../shared/poe2/windows/over-place'
import type { Poe2WindowsChange } from '../../../shared/poe2/windows/windows-state'
import { isWindowlessLaunch } from '../../window/activation/foreground-activation-policy'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { createGameWindow } from './game-window'
import { createGlanceWindow } from './glance-window'
import { createOverGame } from './over-game'
import { sendView } from './tell-windows'
import { savedWindows, saveWindows } from './windows-store'

const DAY_MS = 24 * 3_600_000

/** Over the game it can take nothing from it: no keyboard, no click, no place in Alt+Tab. */
function openOver(place: WindowRect): BrowserWindow {
  const window = createGlanceWindow('over', {
    ...place,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    type: 'toolbar',
    focusable: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false
  })
  window.setAlwaysOnTop(true, 'screen-saver')
  // Never with `forward`: that makes Windows report the mouse of every program to us.
  window.setIgnoreMouseEvents(true)
  return window
}

/** The answer over the game, on this computer's own screens. */
export function overTheGame(outside: {
  readonly isMiniOpen: () => boolean
  /** What the other windows are told. */
  readonly view: () => GlanceView
  /** The app has something else to say of it. */
  readonly tellApp: () => void
}) {
  let isHidden = false
  /** Said until the person closes it or the answer shows again, and not begun twice in a day. */
  const tellHidden = (hides: boolean): void => {
    const now = Date.now()
    const { hiddenToldAt } = savedWindows()
    // A clock that went back does not keep it quiet for longer than a day.
    const isToldToday = hiddenToldAt !== null && Math.abs(now - hiddenToldAt) < DAY_MS
    if (hides === isHidden || (hides && isToldToday)) {
      return
    }
    isHidden = hides
    if (hides) {
      saveWindows({ hiddenToldAt: now })
    }
    outside.tellApp()
  }
  /** The item and nothing else: this window has no use for the conversation nor for what was typed. */
  const view = (): GlanceView => ({
    ...outside.view(),
    snapshot: null,
    question: { id: '', text: '', state: null, elsewhere: null },
    copied: over.card(),
    lastCopied: null
  })
  const over = createOverGame({
    open: openOver,
    game: createGameWindow(),
    cursor: () => screen.getCursorScreenPoint(),
    areaOf: (game, cursor) => {
      const place = game && screen.screenToDipRect(null, game)
      return areaOverGame(
        place,
        place ? screen.getDisplayMatching(place) : screen.getDisplayNearestPoint(cursor)
      )
    },
    settings: () => savedWindows().over,
    isMiniOpen: outside.isMiniOpen,
    tellHidden,
    tell: (window) => sendView(window, view),
    mayShow: () => !isWindowlessLaunch()
  })
  return {
    ...over,
    view,
    state: () => ({ over: savedWindows().over, overHidden: isHidden }),
    change(
      change: Extract<Poe2WindowsChange, { name: 'over' | 'overPlace' | 'overHidden' | 'language' }>
    ): void {
      const { over: now, language } = savedWindows()
      if (change.name === 'overHidden') {
        isHidden = change.value
        return
      }
      if (change.name === 'language') {
        // The app says it at every start.
        if (change.value !== language) {
          saveWindows({ language: change.value })
        }
        return
      }
      if (change.name === 'overPlace') {
        saveWindows({ over: { ...now, place: change.value } })
        return
      }
      saveWindows({ over: { ...now, on: change.value } })
      if (!change.value) {
        isHidden = false
        over.close()
      }
    }
  }
}
