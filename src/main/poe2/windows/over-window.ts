import { screen, type BrowserWindow } from 'electron'
import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { GlanceView } from '../../../shared/poe2/windows/glance'
import { areaOverGame } from '../../../shared/poe2/windows/over-place'
import { itemsToShow, nextToShow, ratesToShow } from '../../../shared/poe2/windows/panel-content'
import type { PanelView } from '../../../shared/poe2/windows/panel'
import type { Poe2WindowsChange } from '../../../shared/poe2/windows/windows-state'
import { isWindowlessLaunch } from '../../window/activation/foreground-activation-policy'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { createGameWindow } from './game-window'
import { createGlanceWindow } from './glance-window'
import { createOverGame } from './over-game'
import { panelSources } from './panel-sources'
import { sendView } from './tell-windows'
import { wholeSearch } from './whole-search'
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
  /** The app tells the other two windows how the build is, so it is known when the panel opens. */
  readonly isOtherOpen: () => boolean
  /** The app has something else to say of it. */
  readonly tellApp: () => void
  /** The keys that work are others: the whole search opened or closed. */
  readonly followShortcut: () => void
}) {
  let isHidden = false
  /** The app told how the build is while some window was there to hear it: older news may be of another. */
  let isFed = false
  const forgetFeed = (): void => {
    isFed &&= over.panel.place() !== null || outside.isOtherOpen()
  }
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
    lastCopied: null,
    cardAt: over.cardAt(),
    panel: panelView()
  })
  function panelView(): PanelView | null {
    const place = over.panel.place()
    if (!place) {
      return null
    }
    const { snapshot, copied, lastCopied } = outside.view()
    const { prices, values, copies, unsought, adjusted } = panelSources.now()
    const { corner, shortcut } = savedWindows().panel
    const { last, before, isDearestFirst } = itemsToShow(copied ?? lastCopied, values(), prices())
    return {
      corner,
      inset: place.inset,
      height: place.seen.height,
      scale: place.scale,
      shortcut,
      copies: copies(),
      last,
      unsought: unsought(),
      isAdjusted: last !== null && adjusted() === last.card.id,
      rates: ratesToShow(prices()),
      before: before.slice(0, place.rows),
      isDearestFirst,
      next: nextToShow(isFed ? snapshot : null)
    }
  }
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
    // The whole search has the place of the card too.
    isMiniOpen: () => outside.isMiniOpen() || whole.isOpen(),
    tellHidden,
    tell: (window) => sendView(window, view),
    mayShow: () => !isWindowlessLaunch(),
    placeOf: (game) => screen.screenToDipRect(null, game),
    corner: () => savedWindows().panel.corner,
    panelChanged: () => {
      forgetFeed()
      outside.tellApp()
    }
  })
  const whole = wholeSearch({
    view: outside.view,
    tellHidden,
    changed: () => {
      if (whole.isOpen()) {
        over.hide()
        over.panel.hide()
      }
      outside.followShortcut()
    }
  })
  panelSources.onChanged(over.panel.tell)
  return {
    ...over,
    whole,
    close(): void {
      over.close()
      whole.close()
    },
    show(card: CopiedItemCard | null): void {
      over.show(card?.whole ? null : card)
      over.panel.tell()
      whole.show(card)
    },
    panel: {
      ...over.panel,
      press(): void {
        whole.close()
        void over.panel
          .toggle()
          .catch((error: unknown) => console.error('[poe2] the panel did not open', error))
      },
      /** The app said how the build is; it may come after the panel closed. */
      fed(): void {
        isFed = over.panel.place() !== null || outside.isOtherOpen()
        over.panel.tell()
      },
      otherClosed: forgetFeed
    },
    view,
    state: () => ({
      over: savedWindows().over,
      overHidden: isHidden,
      whole: savedWindows().whole,
      panel: savedWindows().panel,
      panelShown: over.panel.place() !== null
    }),
    change(
      change: Extract<
        Poe2WindowsChange,
        {
          name:
            | 'over'
            | 'overPlace'
            | 'overHidden'
            | 'language'
            | 'panel'
            | 'panelShortcut'
            | 'panelCorner'
            | 'copyOpens'
            | 'wholeShortcut'
        }
      >
    ): void {
      const { over: now, panel, whole, language } = savedWindows()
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
      if (change.name === 'panel') {
        saveWindows({ panel: { ...panel, on: change.value } })
        if (!change.value) {
          over.panel.hide()
        }
        return
      }
      if (change.name === 'panelShortcut') {
        saveWindows({ panel: { ...panel, shortcut: change.value } })
        over.panel.tell()
        return
      }
      if (change.name === 'panelCorner') {
        saveWindows({ panel: { ...panel, corner: change.value } })
        over.panel.moved()
        return
      }
      if (change.name === 'copyOpens') {
        saveWindows({ whole: { ...whole, opens: change.value } })
        return
      }
      if (change.name === 'wholeShortcut') {
        saveWindows({ whole: { ...whole, shortcut: change.value } })
        return
      }
      if (change.name === 'overPlace') {
        saveWindows({ over: { ...now, place: change.value } })
        return
      }
      saveWindows({ over: { ...now, on: change.value } })
      if (!change.value) {
        isHidden = false
        over.turnedOff()
      }
    }
  }
}
