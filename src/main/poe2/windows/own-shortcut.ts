import { globalShortcut } from 'electron'
import { savedWindows } from './windows-store'

// The shortcut is Windows' own way of telling an app that its keys were pressed; no key is read.
let registered: string | null = null
let taken = false
let choosing = false

/** Without a shortcut of ours nothing over the game could give the mouse back. */
export const shortcutWorks = (): boolean => registered !== null
/** Another program already has it. */
export const isShortcutTaken = (): boolean => taken

/** While the person presses the new keys, the old ones must not act. */
export function setChoosingShortcut(value: boolean): void {
  choosing = value
}

export function releaseShortcut(): void {
  if (registered) {
    globalShortcut.unregister(registered)
    registered = null
  }
}

/** Makes Windows know the shortcut that is saved, and no other. */
export function syncShortcut(press: () => void): void {
  const { mini } = savedWindows()
  const wanted = mini.on && !choosing ? mini.shortcut : null
  if (registered !== wanted) {
    releaseShortcut()
    if (wanted && globalShortcut.register(wanted, press)) {
      registered = wanted
    }
  }
  if (!choosing) {
    taken = wanted !== null && registered === null
  }
}
