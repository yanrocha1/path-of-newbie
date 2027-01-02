import { closeSettings, openSettings, type SettingsPageId } from '../settings/settings-place'
import { openTab, useShellPlace } from '../shell/shell-place'
import type { TabId } from '../shell/tabs'
import { useLastNotices, type NoticeKind } from './last-notices'

/** Where the subject of each one lives, for when the notice itself is gone. */
const PLACE: Readonly<Record<NoticeKind, { page: SettingsPageId } | { tab: TabId }>> = {
  forget: { page: 'data' },
  data: { page: 'data' },
  closed: { page: 'about' },
  follow: { tab: 'build' },
  question: { page: 'character' },
  switch: { tab: 'builds' },
  changed: { tab: 'builds' },
  'which-build': { tab: 'builds' },
  pieces: { tab: 'build' },
  live: { page: 'character' },
  ai: { page: 'character' },
  'ai-missed': { page: 'character' },
  beside: { page: 'general' },
  'panel-key': { page: 'general' },
  unrecognised: { tab: 'build' },
  campaign: { page: 'general' },
  version: { page: 'about' },
  filter: { page: 'filter' },
  vendors: { tab: 'build' },
  'to-game': { tab: 'build' },
  level: { tab: 'playing' }
}

export function backToNotice(kind: NoticeKind): void {
  if (useLastNotices.getState().saying.includes(kind)) {
    closeSettings()
    useShellPlace.setState({ view: 'tabs', bringing: false })
    useLastNotices.setState({ asked: kind })
    return
  }
  const place = PLACE[kind]
  if ('page' in place) {
    openSettings(place.page)
  } else {
    closeSettings()
    openTab(place.tab)
  }
}
