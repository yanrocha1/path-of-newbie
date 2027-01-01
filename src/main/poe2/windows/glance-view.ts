import type { GlanceView } from '../../../shared/poe2/windows/glance'
import { copiedShown } from './copied-shown'
import { isShortcutTaken } from './own-shortcut'
import { shownNow } from './window-question'
import { savedWindows } from './windows-store'

/** What the second screen and the small window are told; the others begin from it. */
export function viewOfBoth(clicksPass: boolean): GlanceView {
  const { mini, language, secondChat } = savedWindows()
  return {
    ...shownNow(),
    language: shownNow().snapshot?.language ?? language,
    opacity: mini.opacity,
    shortcut: mini.shortcut,
    clicksPass,
    alwaysPass: mini.clicksPass,
    shortcutTaken: isShortcutTaken(),
    ...copiedShown.now(),
    secondChat
  }
}
