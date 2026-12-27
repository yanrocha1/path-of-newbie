import { create } from 'zustand'
import type { HighlightTarget } from '../../../../shared/poe2/highlight-targets'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { FIRST_TAB, type TabId } from './tabs'

type ShellPlace = {
  tab: TabId
  view: 'tabs' | 'second'
  /** Only narrow windows act on this: wide ones always show both sides. */
  chatting: boolean
}

/** What the right side shows. */
export const useShellPlace = create<ShellPlace>(() => ({
  tab: FIRST_TAB,
  view: 'tabs',
  chatting: false
}))

/** The first tab is the one to open; a piece already on the open tab changes nothing. */
export function tabsShowing(target: HighlightTarget): readonly [TabId, ...TabId[]] {
  const [kind] = target.split(':')
  switch (kind) {
    case 'gem':
      return ['build']
    case 'tree':
      return ['tree']
    case 'atlas':
      return ['atlas']
    case 'offer':
      return ['shop']
    default:
      return ['build']
  }
}

/** Brings the right side back when only the conversation shows. */
export function showPanel(): void {
  if (usePoe2Preferences.getState().panelHidden) {
    updatePreferences({ panelHidden: false })
  }
}

/** What is lower in a tab is drawn a little after it opens. */
const MARK_FRAMES = 60

function bringMark(number: number, framesLeft: number): void {
  requestAnimationFrame(() => {
    const mark = document.querySelector(`[data-piece-number="${number}"]`)
    if (mark) {
      mark.scrollIntoView({ block: 'nearest' })
    } else if (framesLeft > 0) {
      bringMark(number, framesLeft - 1)
    }
  })
}

/** Shows the piece the person asked for in the conversation. It only looks: nothing changes. */
export function showPiece(target: HighlightTarget, number: number): void {
  const { tab, view } = useShellPlace.getState()
  const tabs = tabsShowing(target)
  useShellPlace.setState({
    tab: view === 'tabs' && tabs.includes(tab) ? tab : tabs[0],
    view: 'tabs',
    chatting: false
  })
  showPanel()
  bringMark(number, MARK_FRAMES)
}

/** Opens a tab from the conversation, also where only one side fits. */
export function openTab(tab: TabId): void {
  useShellPlace.setState({ tab, view: 'tabs', chatting: false })
  showPanel()
}
