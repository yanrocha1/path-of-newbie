import { parseKeybinding } from '../../keybindings/parser'

/** A letter, also with Ctrl, Shift or Alt, may be a skill in the game. F5 and F7 are of this app, and F10 to
 *  F12 of Windows and of the full screen. F8 is the game's own photo too: the settings say so. */
export const DEFAULT_PANEL_SHORTCUT = 'F8'
/** The game's own key for a photo of the screen. Only the panel may have it. */
export const PHOTO_OF_GAME = 'F8'
/** What is left of them: F1 is of the game too, and the ones up to F4 are close to its flasks and to Alt+F4. */
export const DEFAULT_WHOLE_SHORTCUT = 'F9'

export type ShortcutProblem =
  /** It would take a key away from every other program. */
  | 'needs-modifier'
  /** Windows or nearly every program already uses it. */
  | 'reserved'
  | 'not-a-key'

// A shortcut works everywhere, so one of these would stop copying, pasting or closing in any program.
const RESERVED = /^(?:Ctrl\+[A-Z0-9]|Alt\+F4|Ctrl\+F4|(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?F12)$/
const FUNCTION_KEY = /^F(?:[1-9]|1\d|2[0-4])$/
const LETTER_OR_DIGIT = /^[A-Z0-9]$/

/** The key as Electron writes it, or why it cannot be the one that shows the small window. */
export function readShortcut(
  written: string
): { ok: true; accelerator: string } | { ok: false; problem: ShortcutProblem } {
  const parsed = written.length <= 40 ? parseKeybinding(written) : null
  if (!parsed || parsed.doubleTapModifier || parsed.meta) {
    return { ok: false, problem: 'not-a-key' }
  }
  const isFunctionKey = FUNCTION_KEY.test(parsed.key)
  if (!isFunctionKey && !LETTER_OR_DIGIT.test(parsed.key)) {
    return { ok: false, problem: 'not-a-key' }
  }
  const control = parsed.mod || parsed.control
  if (!isFunctionKey && !control && !parsed.alt) {
    return { ok: false, problem: 'needs-modifier' }
  }
  const accelerator = [
    ...(control ? ['Ctrl'] : []),
    ...(parsed.alt ? ['Alt'] : []),
    ...(parsed.shift ? ['Shift'] : []),
    parsed.key
  ].join('+')
  return RESERVED.test(accelerator) ? { ok: false, problem: 'reserved' } : { ok: true, accelerator }
}
