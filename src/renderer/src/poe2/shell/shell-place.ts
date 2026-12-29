import { create } from 'zustand'
import type { HighlightTarget } from '../../../../shared/poe2/highlight-targets'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { isNarrow } from './narrow-window'
import { FIRST_TAB, type TabId } from './tabs'

type ShellPlace = {
  tab: TabId
  view: 'tabs' | 'second'
  /** Somebody asked for the conversation. A narrow window shows only it until this is false; in a
   *  wide one it opens the column, which stays until the person closes it. */
  chatting: boolean
  /** The screen that brings a build is over the tabs, until they or the conversation are asked for. */
  bringing: boolean
}

/** What the right side shows. */
export const useShellPlace = create<ShellPlace>(() => ({
  tab: FIRST_TAB,
  view: 'tabs',
  chatting: false,
  bringing: false
}))

useShellPlace.subscribe((now, before) => {
  if (now.chatting && !before.chatting) {
    updatePreferences({ chatOpen: true })
  }
  if (now.bringing && before.bringing && (now.chatting || now.tab !== before.tab)) {
    useShellPlace.setState({ bringing: false })
  }
})

export function closeChat(): void {
  useShellPlace.setState({ chatting: false })
  updatePreferences({ chatOpen: false, panelHidden: false })
}

/** The bot in the bar: one press opens its column, and another gives the room back. */
export function toggleChat(): void {
  const { chatting, bringing } = useShellPlace.getState()
  const isOpen = bringing ? false : isNarrow() ? chatting : usePoe2Preferences.getState().chatOpen
  if (isOpen) {
    closeChat()
  } else {
    // Already asked for, only the column was closed in between.
    useShellPlace.setState({ chatting: false })
    useShellPlace.setState({ chatting: true })
  }
}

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
    chatting: false,
    bringing: false
  })
  showPanel()
  bringMark(number, MARK_FRAMES)
}

/** The one way to a tab from a button outside the tabs: whatever is over it leaves, also when it is
 *  already the open one, and also where only one side fits. */
export function openTab(tab: TabId): void {
  useShellPlace.setState({ tab, view: 'tabs', chatting: false, bringing: false })
  showPanel()
}
