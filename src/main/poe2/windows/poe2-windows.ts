// The second screen, the mini window that stays over the game and the answer to a copied item that
// shows there by itself. All are ordinary windows of this app. Nothing here reads another program or
// sends it anything: the shortcut only shows or hides our window, keyboard-return.ts only puts back in
// front the window that was there, and game-window.ts only tells whether that is the game.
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
import { viewOfBoth } from './glance-view'
import { rememberPlace, showApp, type GlanceKind } from './glance-window'
import { followKeyboard } from './keyboard-return'
import {
  bringForward,
  createMiniWindow,
  createSecondWindow,
  firstMiniPlace
} from './person-windows'
import { overTheGame } from './over-window'
import {
  releaseShortcuts,
  setChoosingShortcut,
  shortcutWorks,
  syncShortcuts,
  whoHasKeys
} from './own-shortcut'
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
import { savedWindows, saveMini, saveWindows } from './windows-store'

/** The ones the person opens and closes. */
type OwnKind = Exclude<GlanceKind, 'over' | 'whole'>
const open: Record<OwnKind, BrowserWindow | null> = { second: null, mini: null }
/** Who had the keyboard before the mini window; a new one each time it opens. */
let keyboard: ReturnType<typeof followKeyboard> | null = null
/** Asked for, for as long as the mini window is on the screen this time. */
let clicksShouldPass = false

const over = overTheGame({
  isMiniOpen: () => open.mini !== null,
  isOtherOpen: () => open.mini !== null || open.second !== null,
  view: () => glanceView(),
  tellApp,
  followShortcut
})

/** What it asks comes from the item copied last. */
export const feedWholeSearch = over.whole.feed
export const copyOpensWhole = (): boolean => savedWindows().whole.opens !== 'card'

onQuestionChange({ app: () => tellApp(), window: tellBoth })

const clicksPass = (): boolean => clicksShouldPass && shortcutWorks()

export function poe2WindowsState(): Poe2WindowsState {
  return {
    mini: savedWindows().mini,
    ...over.state(),
    miniShown: open.mini !== null,
    secondOpen: open.second !== null,
    ...whoHasKeys(),
    ...tellUnsent()
  }
}

export function glanceWindowOf(sender: WebContents): GlanceKind | null {
  return over.isPage(sender)
    ? 'over'
    : over.whole.isPage(sender)
      ? 'whole'
      : ((['second', 'mini'] as const).find((kind) => open[kind]?.webContents === sender) ?? null)
}

export const glanceView = (): GlanceView => viewOfBoth(clicksPass())

export const viewOf = (kind: GlanceKind): GlanceView =>
  kind === 'over' ? over.view() : kind === 'whole' ? over.whole.view() : glanceView()

/** The mini window only shows: the conversation is in the app. The second screen asks only with the
 *  conversation beside the panel. */
export const mayAsk = (kind: GlanceKind): boolean => kind === 'second' && savedWindows().secondChat

function tellApp(): void {
  sendToTrustedUIRenderer(POE2_WINDOWS_CHANNELS.changed, poe2WindowsState())
}

const tellWindow = (window: BrowserWindow | null): void => sendView(window, glanceView)

function tellBoth(): void {
  tellWindow(open.second)
  tellWindow(open.mini)
}

export function showInPoe2Windows(report: WindowsReport): void {
  const answering = (shown: WindowsReport['shown'] | null): boolean =>
    shown?.chat.status === 'answering'
  // A new answer needs the place where the item is.
  const begins = answering(report.shown) && !answering(shownNow().snapshot)
  takeReport(report)
  const { copied } = copiedShown.now()
  if (begins && copied && (open.mini || open.second)) {
    copiedShown.act({ name: 'item-dismiss', id: copied.id })
  }
  tellBoth()
  over.panel.fed()
}

/** On the windows that are open, and over the game when none is there to show it. */
export function showCopiedItem(card: CopiedItemCard | null): void {
  copiedShown.take(card)
  tellBoth()
  over.show(card)
}

/** Known after its card was closed: nothing comes over the game. */
export const showServedLate = (card: CopiedItemCard): void => copiedShown.served(card, tellBoth)

export const onCopiedItemAct = copiedShown.onAct

function keepOpen(kind: OwnKind, window: BrowserWindow): void {
  open[kind] = window
  window.on('restore', () => tellWindow(window))
  window.on('moved', () => bringBack(window))
  window.on('closed', () => {
    if (open[kind] === window) {
      open[kind] = null
      over.panel.otherClosed()
      tellApp()
    }
  })
}

function openSecond(): void {
  if (open.second) {
    bringForward(open.second)
    return
  }
  const { window, fills } = createSecondWindow(getTrustedUIRendererWindow())
  keepOpen('second', window)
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

function applyClicksPass(): void {
  // Never with `forward`: that makes Windows report the mouse of every program to us.
  open.mini?.setIgnoreMouseEvents(clicksPass())
}

function openMini(): void {
  if (open.mini) {
    return
  }
  over.hide()
  const { mini, miniBounds } = savedWindows()
  const window = createMiniWindow(mini, miniBounds)
  keepOpen('mini', window)
  const follows = followKeyboard(window)
  keyboard = follows
  clicksShouldPass = mini.clicksPass
  applyClicksPass()
  rememberPlace(window, (bounds) => saveWindows({ miniBounds: bounds }))
  window.once('ready-to-show', () => {
    if (!isWindowlessLaunch()) {
      // Inactive: the game keeps the keyboard.
      window.showInactive()
      follows.look()
    }
  })
  tellApp()
}

/** Closed, not hidden: what is not on the screen takes no memory. */
function closeWindow(kind: OwnKind): void {
  if (kind === 'mini') {
    keyboard?.giveBack()
    keyboard = null
  }
  open[kind]?.close()
}

function followShortcut(): void {
  syncShortcuts({
    mini: () => (open.mini ? closeWindow('mini') : openMini()),
    panel: over.panel.press,
    whole: () => void over.whole.press(),
    isWholeOpen: over.whole.isOpen,
    keysChanged: tellApp
  })
  applyClicksPass()
}

/** The app's page is there, for the first time or again, so the shortcut may start working. */
export function startPoe2Windows(): Poe2WindowsState {
  setChoosingShortcut(false)
  followScreens(() => [open.second, open.mini])
  followShortcut()
  questionDesk.lost()
  return poe2WindowsState()
}

export function changePoe2Windows(change: Poe2WindowsChange): Poe2WindowsState {
  switch (change.name) {
    case 'mini':
      saveMini({ on: change.value })
      if (change.value) {
        openMini()
      } else {
        closeWindow('mini')
      }
      break
    case 'miniShown':
      if (!change.value) {
        closeWindow('mini')
      } else if (savedWindows().mini.on) {
        openMini()
      }
      break
    case 'second':
      if (change.value) {
        openSecond()
      } else {
        closeWindow('second')
      }
      break
    case 'clicksPass':
      saveMini({ clicksPass: change.value })
      clicksShouldPass = change.value
      break
    case 'miniPlace':
      saveWindows({ miniBounds: null })
      open.mini?.setBounds(firstMiniPlace())
      break
    case 'choosingShortcut':
      setChoosingShortcut(change.value)
      break
    case 'shortcut':
      setChoosingShortcut(false)
      saveMini({ shortcut: change.value })
      break
    case 'opacity':
      saveMini({ opacity: change.value })
      open.mini?.setOpacity(change.value / 100)
      break
    default:
      over.change(change)
  }
  followShortcut()
  tellWindow(open.mini)
  tellApp()
  return poe2WindowsState()
}

export function actOnGlance(kind: GlanceKind, act: GlanceAct): void {
  if (kind === 'over') {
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
  const window = open[kind]
  switch (act.name) {
    case 'hide':
      closeWindow(kind)
      break
    case 'open-app':
      showApp()
      break
    case 'leave':
      keyboard?.giveBack()
      break
    case 'let-clicks-pass':
      if (kind === 'mini' && shortcutWorks()) {
        clicksShouldPass = true
        applyClicksPass()
        keyboard?.giveBack()
        tellWindow(window)
      }
      break
    case 'opacity':
      if (kind === 'mini') {
        changePoe2Windows(act)
      }
      break
    case 'item-dismiss':
    case 'item-ask':
    case 'item-search':
    case 'item-wear':
      if (kind === 'mini') {
        copiedShown.act(act)
      }
      break
    case 'second-chat':
      if (kind === 'second') {
        saveWindows({ secondChat: act.value })
        tellWindow(window)
      }
      break
    default:
      if (mayAsk(kind) && act.name !== 'whole-push') {
        actOnQuestion(act)
      }
  }
}

/** With the app's own window gone nothing feeds these two, and the shortcut is given back. */
export function closePoe2Windows(): void {
  closeWindow('second')
  closeWindow('mini')
  over.close()
  releaseShortcuts()
  takeReport(null)
}
