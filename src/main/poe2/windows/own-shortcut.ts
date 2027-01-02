import { globalShortcut } from 'electron'
import type { Poe2WindowsState } from '../../../shared/poe2/windows/windows-state'
import { gameFront } from '../live/game-front'
import { savedWindows } from './windows-store'

// A shortcut is Windows' own way of telling an app that its keys were pressed; no key is read.
/** Only with the game in front, so that every other program keeps its keys. */
type OwnShortcut = 'panel' | 'whole'
type Act = Record<OwnShortcut, () => void> & {
  /** Who has the keys of one of them is not who had them. */
  readonly keysChanged: () => void
  /** Those of the panel work now: the game is in front. */
  readonly panelWorks: () => void
  /** With its own window in front, the same keys still close it. */
  readonly isWholeOpen: () => boolean
}

/** The one before keeps the keys both have. */
const ALL: readonly OwnShortcut[] = ['panel', 'whole']

/** How soon the keys go back to the other programs once the game leaves the front. */
const LOOK_MS = 250

const registered: Record<OwnShortcut, string | null> = { panel: null, whole: null }
type Tried = { readonly keys: string; readonly isTaken: boolean } | null
/** The keys that were asked for last, and whether another program had them. */
const tried: Record<OwnShortcut, Tried> = { panel: null, whole: null }
let choosing = false
let isGameInFront = false
let unfollow: (() => void) | null = null
let act: Act | null = null

/** Only there does the app know that the game is in front. */
const keysOf = (own: OwnShortcut): string | null => {
  const { panel, whole } = savedWindows()
  if (process.platform !== 'win32') {
    return null
  }
  return own === 'whole' ? whole.shortcut : panel.on ? panel.shortcut : null
}

const isTakenFrom = (own: OwnShortcut, keys: string): boolean =>
  tried[own]?.keys === keys && tried[own].isTaken

export function whoHasKeys(): Pick<Poe2WindowsState, 'panelKeyTaken' | 'wholeKeyOf'> {
  const [panel, whole] = [keysOf('panel'), keysOf('whole')]
  return {
    panelKeyTaken: panel !== null && isTakenFrom('panel', panel),
    wholeKeyOf:
      whole === null
        ? null
        : whole === panel
          ? 'panel'
          : isTakenFrom('whole', whole)
            ? 'other'
            : null
  }
}
const owners = (): string => JSON.stringify(whoHasKeys())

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
  if (ALL.every((own) => keysOf(own) === null)) {
    unfollow?.()
    return
  }
  if (unfollow) {
    return
  }
  isGameInFront = gameFront.isNow()
  const stop = gameFront.onChanged((isInFront) => {
    isGameInFront = isInFront
    const before = owners()
    sync()
    if (owners() !== before) {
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
  release('panel')
  release('whole')
}

function sync(): void {
  if (!act) {
    return
  }
  const { panel, whole, isWholeOpen } = act
  const press = { panel, whole }
  const wanted = ALL.map((own) => {
    const keys = choosing ? null : keysOf(own)
    const isFree = !(own === 'whole' && keysOf('panel') === keys)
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
  if (registered.panel && isGameInFront) {
    act.panelWorks()
  }
}

/** Makes Windows know the shortcuts that are saved, and no other. */
export function syncShortcuts(next: Act): void {
  act = next
  followGame()
  sync()
}
