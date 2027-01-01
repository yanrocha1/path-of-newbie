import { globalShortcut } from 'electron'
import type { Poe2WindowsState } from '../../../shared/poe2/windows/windows-state'
import { gameFront } from '../live/game-front'
import { savedWindows } from './windows-store'

// A shortcut is Windows' own way of telling an app that its keys were pressed; no key is read.
/** Only with the game in front, so that every other program keeps its keys. */
type InGame = 'panel' | 'whole'
type OwnShortcut = 'mini' | InGame
type Act = Record<OwnShortcut, () => void> & {
  /** Who has the keys of one of them is not who had them. */
  readonly keysChanged: () => void
  /** With its own window in front, the same keys still close it. */
  readonly isWholeOpen: () => boolean
}

/** The one before keeps the keys both have. */
const IN_GAME: readonly InGame[] = ['panel', 'whole']

/** How soon the keys go back to the other programs once the game leaves the front. */
const LOOK_MS = 250

const registered: Record<OwnShortcut, string | null> = { mini: null, panel: null, whole: null }
let isMiniTaken = false
type Tried = { readonly keys: string; readonly isTaken: boolean } | null
/** The keys that were asked for last, and whether another program had them. */
const tried: Record<InGame, Tried> = { panel: null, whole: null }
let choosing = false
let isGameInFront = false
let unfollow: (() => void) | null = null
let act: Act | null = null

/** Without a shortcut of ours nothing over the game could give the mouse back. */
export const shortcutWorks = (): boolean => registered.mini !== null
/** Another program already has it. */
export const isShortcutTaken = (): boolean => isMiniTaken

/** Only there does the app know that the game is in front. */
const keysOf = (own: InGame): string | null => {
  const { panel, whole } = savedWindows()
  if (process.platform !== 'win32') {
    return null
  }
  return own === 'whole' ? whole.shortcut : panel.on ? panel.shortcut : null
}

/** The small window goes first: without its keys the mouse could stay behind it. */
const isOfMini = (keys: string): boolean => {
  const { mini } = savedWindows()
  return mini.on && mini.shortcut === keys
}

type Owner = Poe2WindowsState['wholeKeyOf']
function ownerOf(own: InGame): Owner {
  const keys = keysOf(own)
  if (keys === null) {
    return null
  }
  if (isOfMini(keys)) {
    return 'mini'
  }
  if (own === 'whole' && keysOf('panel') === keys) {
    return 'panel'
  }
  return tried[own]?.keys === keys && tried[own].isTaken ? 'other' : null
}

export function panelKeyOf(): Poe2WindowsState['panelKeyOf'] {
  const owner = ownerOf('panel')
  return owner === 'panel' ? null : owner
}

export const whoHasKeys = () => ({
  shortcutTaken: isMiniTaken,
  panelKeyOf: panelKeyOf(),
  wholeKeyOf: ownerOf('whole')
})

/** While the person presses the new keys, the old ones must not act. */
export function setChoosingShortcut(value: boolean): void {
  choosing = value
  tried.panel = null
  tried.whole = null
}

function release(own: OwnShortcut): void {
  const keys = registered[own]
  if (keys) {
    globalShortcut.unregister(keys)
    registered[own] = null
  }
}

function followGame(): void {
  if (IN_GAME.every((own) => keysOf(own) === null)) {
    unfollow?.()
    return
  }
  if (unfollow) {
    return
  }
  isGameInFront = gameFront.isNow()
  const stop = gameFront.onChanged((isInFront) => {
    isGameInFront = isInFront
    const before = IN_GAME.map(ownerOf).join()
    sync()
    if (IN_GAME.map(ownerOf).join() !== before) {
      act?.keysChanged()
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
  release('whole')
}

function sync(): void {
  if (!act) {
    return
  }
  const { panel, whole, isWholeOpen } = act
  const press: Record<InGame, () => void> = { panel, whole }
  const { mini } = savedWindows()
  const miniKeys = mini.on && !choosing ? mini.shortcut : null
  const wanted = IN_GAME.map((own) => {
    const keys = choosing ? null : keysOf(own)
    const isFree =
      keys !== null && !isOfMini(keys) && !(own === 'whole' && keysOf('panel') === keys)
    return {
      own,
      keys: isFree ? keys : null,
      isIn: isGameInFront || (own === 'whole' && isWholeOpen())
    }
  })
  // All are given back first: one may be taking the keys another had.
  for (const { own, keys, isIn } of wanted) {
    if (registered[own] !== keys || !isIn) {
      release(own)
    }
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
  for (const { own, keys, isIn } of wanted) {
    if (keys && !registered[own] && (isIn || tried[own]?.keys !== keys)) {
      const isOurs = globalShortcut.register(keys, press[own])
      tried[own] = { keys, isTaken: !isOurs }
      registered[own] = isOurs ? keys : null
      if (!isIn) {
        release(own)
      }
    }
  }
}

/** Makes Windows know the shortcuts that are saved, and no other. */
export function syncShortcuts(next: Act): void {
  act = next
  followGame()
  sync()
}
