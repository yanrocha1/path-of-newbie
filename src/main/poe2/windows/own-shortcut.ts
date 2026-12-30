import { globalShortcut } from 'electron'
import { savedWindows } from './windows-store'

// A shortcut is Windows' own way of telling an app that its keys were pressed; no key is read.
type OwnShortcut = 'mini' | 'panel'
const registered: Record<OwnShortcut, string | null> = { mini: null, panel: null }
const taken: Record<OwnShortcut, boolean> = { mini: false, panel: false }
let choosing = false

/** Without a shortcut of ours nothing over the game could give the mouse back. */
export const shortcutWorks = (): boolean => registered.mini !== null
/** Another program already has it. */
export const isShortcutTaken = (): boolean => taken.mini

/** The small window goes first: without its keys the mouse could stay behind it. */
export function panelKeyOf(): 'mini' | 'other' | null {
  const { mini, panel } = savedWindows()
  return !taken.panel ? null : mini.on && mini.shortcut === panel.shortcut ? 'mini' : 'other'
}

/** While the person presses the new keys, the old ones must not act. */
export function setChoosingShortcut(value: boolean): void {
  choosing = value
}

function release(own: OwnShortcut): void {
  const keys = registered[own]
  if (keys) {
    globalShortcut.unregister(keys)
    registered[own] = null
  }
}

export function releaseShortcuts(): void {
  release('mini')
  release('panel')
}

/** Makes Windows know the shortcuts that are saved, and no other. */
export function syncShortcuts(press: Record<OwnShortcut, () => void>): void {
  const { mini, panel } = savedWindows()
  const wanted: Record<OwnShortcut, string | null> = {
    mini: mini.on && !choosing ? mini.shortcut : null,
    // Only there does the app know that the game is in front.
    panel: panel.on && process.platform === 'win32' && !choosing ? panel.shortcut : null
  }
  const both = ['mini', 'panel'] as const
  // All are given back first: one may be taking the keys the other had.
  for (const own of both) {
    if (registered[own] !== wanted[own] || (own === 'panel' && wanted.mini === registered.panel)) {
      release(own)
    }
  }
  for (const own of both) {
    const keys = wanted[own]
    const isOurs = own === 'panel' && keys === registered.mini
    if (keys && !registered[own] && !isOurs && globalShortcut.register(keys, press[own])) {
      registered[own] = keys
    }
    if (!choosing) {
      taken[own] = keys !== null && registered[own] === null
    }
  }
}
