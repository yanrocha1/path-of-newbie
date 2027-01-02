import { screen, type BrowserWindow } from 'electron'
import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { GlanceAct, GlanceView } from '../../../shared/poe2/windows/glance'
import { itemsToShow, ratesToShow } from '../../../shared/poe2/windows/panel-content'
import { MOST_BEFORE, type PanelView } from '../../../shared/poe2/windows/panel'
import type { Poe2WindowsChange } from '../../../shared/poe2/windows/windows-state'
import { isWindowlessLaunch } from '../../window/activation/foreground-activation-policy'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { areasOfGame, openAboveGame } from './above-game'
import { createGameWindow } from './game-window'
import { createOneAtATime } from './one-at-a-time'
import { showApp } from './glance-window'
import { createOverGame } from './over-game'
import { createPanelGuard } from './panel-guard'
import { createPanelKeyNews } from './panel-key-news'
import { panelSources } from './panel-sources'
import { createPanelWindow } from './panel-window'
import { sendView } from './tell-windows'
import { wholeSearch } from './whole-search'
import { savedWindows, saveWindows } from './windows-store'

const DAY_MS = 24 * 3_600_000
const NO_QUESTION: GlanceView['question'] = { id: '', text: '', state: null, elsewhere: null }

/** It can take nothing from the game: no keyboard and no click. */
function openUnpressed(kind: 'over' | 'news', place: WindowRect): BrowserWindow {
  const window = openAboveGame(kind, place, { focusable: false })
  // Never with `forward`: that makes Windows report the mouse of every program to us.
  window.setIgnoreMouseEvents(true)
  return window
}

/** What is over the game, on this computer's own screens. */
export function overTheGame(outside: {
  /** What the second screen is told. */
  readonly view: () => GlanceView
  /** The app has something else to say of it. */
  readonly tellApp: () => void
  /** The keys that work are others: the whole search opened or closed. */
  readonly followShortcut: () => void
}) {
  let isHidden = false
  /** The app told how the build is since the panel opened: older news may be of another. */
  let isFed = false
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
    question: NO_QUESTION,
    copied: over.card(),
    lastCopied: null
  })
  function panelItems(): PanelView {
    const { copied, lastCopied } = outside.view()
    const { prices, values, copies, unsought, adjusted } = panelSources.now()
    const { last, before, isDearestFirst } = itemsToShow(copied ?? lastCopied, values(), prices())
    return {
      copies: copies(),
      last,
      unsought: unsought(),
      isAdjusted: last !== null && adjusted() === last.card.id,
      rates: ratesToShow(prices()),
      before: before.slice(0, MOST_BEFORE),
      isDearestFirst
    }
  }
  const panelView = (): GlanceView => {
    const told = outside.view()
    return {
      ...told,
      snapshot: isFed ? told.snapshot : null,
      question: NO_QUESTION,
      panel: panelItems()
    }
  }
  const onlyOne = createOneAtATime()
  const over = createOverGame({
    open: (place) => openUnpressed('over', place),
    game: createGameWindow(),
    cursor: () => screen.getCursorScreenPoint(),
    areaOf: (game, cursor) => areasOfGame(game, cursor).usable,
    settings: () => savedWindows().over,
    isSearching: () => whole.isOpen(),
    tellHidden,
    tell: (window) => sendView(window, view),
    mayShow: () => !isWindowlessLaunch(),
    panel: { at: () => panel.place(), hide: () => panel.close() }
  })
  const newsView = (): GlanceView => ({ ...view(), copied: null })
  const news = createPanelKeyNews({
    isUntold: () => savedWindows().isPanelKeyNew,
    told: () => saveWindows({ isPanelKeyNew: false }),
    open: (place) => openUnpressed('news', place),
    game: createGameWindow(),
    areaOf: (game) => areasOfGame(game, screen.getCursorScreenPoint()).usable,
    tell: (window) => sendView(window, newsView),
    mayShow: () => !isWindowlessLaunch()
  })
  const panelBegins = onlyOne.add(() => panel.close())
  const panel = createPanelWindow({
    // Never the keyboard, and so no place in Alt+Tab either.
    open: (place) => openAboveGame('panel', place, { focusable: false }),
    game: createGameWindow(),
    areaOf: (game) => {
      const areas = areasOfGame(game, screen.getCursorScreenPoint())
      return areas.game ?? areas.usable
    },
    cursor: () => screen.getCursorScreenPoint(),
    kept: () => savedWindows().panelPlace,
    keep: (panelPlace) => saveWindows({ panelPlace }),
    tell: (window) => sendView(window, panelView),
    mayShow: () => !isWindowlessLaunch(),
    tellHidden,
    begins: () => {
      panelBegins()
      news.known()
    },
    changed: () => {
      isFed = false
      over.makeRoom()
      outside.tellApp()
    },
    moved: () => over.makeRoom(),
    guard: createPanelGuard()
  })
  const whole = wholeSearch({
    view: outside.view,
    begins: onlyOne.add(() => whole.close()),
    tellHidden,
    changed: () => {
      if (whole.isOpen()) {
        over.hide()
      }
      outside.followShortcut()
    }
  })
  panelSources.onChanged(panel.tell)
  return {
    ...over,
    whole,
    news,
    newsView,
    close(): void {
      news.close()
      over.close()
      whole.close()
      panel.close()
    },
    show(card: CopiedItemCard | null): void {
      if (card) {
        news.close()
      }
      // First: the card does not come while the search has its place.
      whole.show(card)
      over.show(card?.whole ? null : card)
      panel.tell()
    },
    panel: {
      isPage: panel.isPage,
      /** Only its own page asks for it. */
      view: () => {
        panel.heard()
        return panelView()
      },
      close: panel.close,
      press: () =>
        void panel
          .toggle()
          .catch((error: unknown) => console.error('[poe2] the panel did not open', error)),
      /** The app said how the build is. */
      fed(isOfPanel: boolean): void {
        isFed ||= panel.isOpen() && isOfPanel
        panel.tell()
      },
      act(act: GlanceAct): void {
        if (act.name === 'panel-hold') {
          panel.hold(act.how)
        } else if (act.name === 'panel-pull') {
          panel.pull()
        } else if (act.name === 'panel-drop') {
          panel.drop()
        } else if (act.name === 'open-app') {
          showApp()
        } else {
          throw new Error('Blocked by Path of Newbie: this window only shows')
        }
      }
    },
    view,
    state: () => ({
      over: savedWindows().over,
      overHidden: isHidden,
      whole: savedWindows().whole,
      panel: savedWindows().panel,
      panelShown: panel.isOpen()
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
            | 'panelOpacity'
            | 'panelPlace'
            | 'copyOpens'
            | 'wholeShortcut'
        }
      >
    ): void {
      const { over: now, panel: ofPanel, whole, language } = savedWindows()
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
        saveWindows({ panel: { ...ofPanel, on: change.value } })
        if (!change.value) {
          panel.close()
        }
        return
      }
      if (change.name === 'panelShortcut' || change.name === 'panelOpacity') {
        const { name, value } = change
        saveWindows({
          panel: {
            ...ofPanel,
            ...(name === 'panelOpacity' ? { opacity: value } : { shortcut: value })
          },
          ...(name === 'panelShortcut' && { isPanelKeyNew: false })
        })
        panel.tell()
        return
      }
      if (change.name === 'panelPlace') {
        panel.reset()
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
        over.close()
      }
    }
  }
}
