import { KEYBINDING_DEFINITIONS } from '../../../../shared/keybindings/definitions'
import { readShortcut } from '../../../../shared/poe2/windows/shortcut'

/** Of our own pages, beside the ones Orca lists. */
const OURS: readonly string[] = ['F5']

const inWindows = (written: string): string | null => {
  const read = readShortcut(written)
  return read.ok ? read.accelerator : null
}

/** The app does something else with these keys, so taking them everywhere would stop it. */
export const isShortcutOfApp = (keys: string): boolean =>
  OURS.includes(keys) ||
  KEYBINDING_DEFINITIONS.some(({ defaultBindings }) =>
    defaultBindings.win32.some((written) => inWindows(written) === keys)
  )
