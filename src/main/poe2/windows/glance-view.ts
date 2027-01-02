import type { GlanceView } from '../../../shared/poe2/windows/glance'
import { copiedShown } from './copied-shown'
import { shownNow } from './window-question'
import { savedWindows } from './windows-store'

/** What the second screen is told; the others begin from it. */
export function viewOfSecond(): GlanceView {
  const { panel, language, secondChat } = savedWindows()
  return {
    ...shownNow(),
    language: shownNow().snapshot?.language ?? language,
    opacity: panel.opacity,
    shortcut: panel.shortcut,
    ...copiedShown.now(),
    secondChat
  }
}
