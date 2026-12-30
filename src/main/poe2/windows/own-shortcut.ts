import { globalShortcut } from 'electron'
import { gameFront } from '../live/game-front'
import { savedWindows } from './windows-store'

// A shortcut is Windows' own way of telling an app that its keys were pressed; no key is read.
type OwnShortcut = 'mini' | 'panel'
type Act = Record<OwnShortcut, () => void> & { readonly panelKeyChanged: () => void }

/** How soon the panel's keys go back to the other programs once the game leaves the front. */
const LOOK_MS = 250

const registered: Record<OwnShortcut, string | null> = { mini: null, panel: null }
let isMiniTaken = false
/** The panel's keys that were asked for last, and whether another program had them. */
let tried: { readonly keys: string; readonly isTaken: boolean } | null = null
let choosing = false
let isGameInFront = false
let unfollow: (() => void) | null = null
let act: Act | null = null

/** Without a shortcut of ours nothing over the game could give the mouse back. */
export const shortcutWorks = (): boolean => registered.mini !== null
/** Another program already has it. */
export const isShortcutTaken = (): boolean => isMiniTaken

/** Only there does the app know that the game is in front. */
const panelKeys = (): string | null => {
  const { panel } = savedWindows()
  return panel.on && process.platform === 'win32' ? panel.shortcut : null
}

/** The small window goes first: without its keys the mouse could stay behind it. */
const isOfMini = (keys: string): boolean => {
  const { mini } = savedWindows()
  return mini.on && mini.shortcut === keys
}

export function panelKeyOf(): 'mini' | 'other' | null {
  const keys = panelKeys()
  if (keys === null) {
    return null
  }
  return isOfMini(keys) ? 'mini' : tried?.keys === keys && tried.isTaken ? 'other' : null
}

export const whoHasKeys = () => ({ shortcutTaken: isMiniTaken, panelKeyOf: panelKeyOf() })

/** While the person presses the new keys, the old ones must not act. */
export function setChoosingShortcut(value: boolean): void {
  choosing = value
  tried = null
}

function release(own: OwnShortcut): void {
  const keys = registered[own]
  if (keys) {
    globalShortcut.unregister(keys)
    registered[own] = null
  }
}

function followGame(): void {
  if (panelKeys() === null) {
    unfollow?.()
    return
  }
  if (unfollow) {
    return
  }
  isGameInFront = gameFront.isNow()
  const stop = gameFront.onChanged((isInFront) => {
    isGameInFront = isInFront
    const before = panelKeyOf()
    sync()
    if (panelKeyOf() !== before) {
      act?.panelKeyChanged()
    }
  })
  const timer = setInterval(gameFront.isNow, LOOK_MS)
  timer.unref()
  unfollow = () => {
    clearInterval(timer)
    stop()
    isGameInFront = false
    unfollow = null
  }
}

export function releaseShortcuts(): void {
  unfollow?.()
  release('mini')
  release('panel')
}

function sync(): void {
  if (!act) {
    return
  }
  const { mini } = savedWindows()
  const miniKeys = mini.on && !choosing ? mini.shortcut : null
  const keys = choosing ? null : panelKeys()
  const ofPanel = keys !== null && !isOfMini(keys) ? keys : null
  // Both are given back first: one may be taking the keys the other had.
  if (registered.panel !== ofPanel || !isGameInFront) {
    release('panel')
  }
  if (registered.mini !== miniKeys) {
    release('mini')
  }
  if (miniKeys && !registered.mini && globalShortcut.register(miniKeys, act.mini)) {
    registered.mini = miniKeys
  }
  if (!choosing) {
    isMiniTaken = miniKeys !== null && registered.mini === null
  }
  // Away from the game they are asked for only once, to know whether another program has them.
  if (ofPanel && !registered.panel && (isGameInFront || tried?.keys !== ofPanel)) {
    const isOurs = globalShortcut.register(ofPanel, act.panel)
    tried = { keys: ofPanel, isTaken: !isOurs }
    registered.panel = isOurs ? ofPanel : null
    if (!isGameInFront) {
      release('panel')
    }
  }
}

/** Makes Windows know the shortcuts that are saved, and no other: the panel's only while the game is in
 *  front, so that every other program keeps its keys. */
export function syncShortcuts(next: Act): void {
  act = next
  followGame()
  sync()
}
