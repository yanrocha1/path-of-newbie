// The second screen, the panel the person opens over the game and the answer to a copied item that shows
// there by itself. All are ordinary windows of this app. Nothing here reads another program or sends it
// anything: the shortcut only opens or closes our window, and game-window.ts only tells whether the one in
// front is the game.
import type { BrowserWindow, WebContents } from 'electron'
import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { GlanceAct, GlanceView, WindowsReport } from '../../../shared/poe2/windows/glance'
import { isPlayingAct } from '../../../shared/poe2/windows/playing-acts'
import {
  POE2_WINDOWS_CHANNELS,
  type Poe2WindowsChange,
  type Poe2WindowsState
} from '../../../shared/poe2/windows/windows-state'
import { getTrustedUIRendererWindow, sendToTrustedUIRenderer } from '../../ipc/ui'
import {
  isWindowlessLaunch,
  showWindowWithoutStealingFocus
} from '../../window/activation/foreground-activation-policy'
import { copiedShown } from './copied-shown'
import { viewOfSecond } from './glance-view'
import { rememberPlace, showApp, type GlanceKind } from './glance-window'
import { bringForward, createSecondWindow } from './person-windows'
import { overTheGame } from './over-window'
import { releaseShortcuts, setChoosingShortcut, syncShortcuts, whoHasKeys } from './own-shortcut'
import { sendView, tellPlaying } from './tell-windows'
import { bringBack, followScreens } from './window-place'
import {
  actOnQuestion,
  onQuestionChange,
  questionDesk,
  shownNow,
  takeReport,
  tellUnsent
} from './window-question'
import { savedWindows, saveWindows } from './windows-store'

let second: BrowserWindow | null = null

const over = overTheGame({ view: () => glanceView(), tellApp, followShortcut })

/** What it asks comes from the item copied last. */
export const feedWholeSearch = over.whole.feed
export const copyOpensWhole = (): boolean => savedWindows().whole.opens !== 'card'

onQuestionChange({ app: () => tellApp(), window: () => tellSecond() })

export function poe2WindowsState(): Poe2WindowsState {
  return {
    ...over.state(),
    secondOpen: second !== null,
    ...whoHasKeys(),
    ...tellUnsent()
  }
}

export function glanceWindowOf(sender: WebContents): GlanceKind | null {
  return over.isPage(sender)
    ? 'over'
    : over.panel.isPage(sender)
      ? 'panel'
      : over.whole.isPage(sender)
        ? 'whole'
        : over.news.isPage(sender)
          ? 'news'
          : second?.webContents === sender
            ? 'second'
            : null
}

export const glanceView = (): GlanceView => viewOfSecond()

const VIEWS: Record<GlanceKind, () => GlanceView> = {
  second: glanceView,
  over: over.view,
  panel: over.panel.view,
  whole: over.whole.view,
  news: over.newsView
}
export const viewOf = (kind: GlanceKind): GlanceView => VIEWS[kind]()

/** What is over the game only shows: the conversation is in the app. The second screen asks only with
 *  the conversation beside the panel. */
export const mayAsk = (kind: GlanceKind): boolean => kind === 'second' && savedWindows().secondChat

function tellApp(): void {
  sendToTrustedUIRenderer(POE2_WINDOWS_CHANNELS.changed, poe2WindowsState())
}

const tellSecond = (): void => sendView(second, glanceView)

export function showInPoe2Windows(report: WindowsReport): void {
  const answering = (shown: WindowsReport['shown'] | null): boolean =>
    shown?.chat.status === 'answering'
  // A new answer needs the place where the item is.
  const begins = answering(report.shown) && !answering(shownNow().snapshot)
  takeReport(report)
  const { copied } = copiedShown.now()
  if (begins && copied && second) {
    copiedShown.act({ name: 'item-dismiss', id: copied.id })
  }
  tellSecond()
  over.panel.fed(Boolean(report.shown.panel))
}

/** On the windows that are open, and over the game when none is there to show it. */
export function showCopiedItem(card: CopiedItemCard | null): void {
  copiedShown.take(card)
  tellSecond()
  over.show(card)
}

/** Known after its card was closed: nothing comes over the game. */
export const showServedLate = (card: CopiedItemCard): void => copiedShown.served(card, tellSecond)

export const onCopiedItemAct = copiedShown.onAct

function openSecond(): void {
  if (second) {
    bringForward(second)
    return
  }
  const { window, fills } = createSecondWindow(getTrustedUIRendererWindow())
  second = window
  window.on('restore', tellSecond)
  window.on('moved', () => bringBack(window))
  window.on('closed', () => {
    if (second === window) {
      second = null
      tellApp()
    }
  })
  rememberPlace(window, (bounds, maximized) =>
    saveWindows({ secondBounds: bounds, secondMaximized: maximized })
  )
  window.once('ready-to-show', () => {
    if (fills && !isWindowlessLaunch()) {
      window.maximize()
    }
    showWindowWithoutStealingFocus(window)
  })
  tellApp()
}

function followShortcut(): void {
  syncShortcuts({
    panel: over.panel.press,
    whole: () => void over.whole.press(),
    isWholeOpen: over.whole.isOpen,
    keysChanged: tellApp,
    panelWorks: over.news.keyWorks
  })
}

/** The app's page is there, for the first time or again, so the shortcut may start working. */
export function startPoe2Windows(): Poe2WindowsState {
  setChoosingShortcut(false)
  followScreens(() => [second])
  followShortcut()
  questionDesk.lost()
  return poe2WindowsState()
}

export function changePoe2Windows(change: Poe2WindowsChange): Poe2WindowsState {
  switch (change.name) {
    case 'second':
      if (change.value) {
        openSecond()
      } else {
        second?.close()
      }
      break
    case 'choosingShortcut':
      setChoosingShortcut(change.value)
      break
    case 'panelShortcut':
    case 'wholeShortcut':
      // The page tells it too, and only after this.
      setChoosingShortcut(false)
      over.change(change)
      break
    default:
      over.change(change)
  }
  followShortcut()
  tellApp()
  return poe2WindowsState()
}

export function actOnGlance(kind: GlanceKind, act: GlanceAct): void {
  if (kind === 'over' || kind === 'news') {
    throw new Error('Blocked by Path of Newbie: this window only shows')
  }
  if (kind === 'whole') {
    over.whole.act(act)
    return
  }
  if (isPlayingAct(act)) {
    tellPlaying(act)
    return
  }
  if (kind === 'panel') {
    over.panel.act(act)
    return
  }
  switch (act.name) {
    case 'hide':
      second?.close()
      break
    case 'open-app':
      showApp()
      break
    case 'second-chat':
      saveWindows({ secondChat: act.value })
      tellSecond()
      break
    case 'panel-hold':
    case 'panel-pull':
    case 'panel-drop':
    case 'item-dismiss':
    case 'item-search':
      break
    default:
      if (mayAsk(kind) && act.name !== 'whole-push') {
        actOnQuestion(act)
      }
  }
}

/** With the app's own window gone nothing feeds them, and the shortcut is given back. */
export function closePoe2Windows(): void {
  second?.close()
  over.close()
  releaseShortcuts()
  takeReport(null)
}
