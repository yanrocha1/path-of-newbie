import type { TextKey } from '../i18n/use-text'
import type { IconName } from './Icon'

export type TabId =
  | 'playing'
  | 'leveling'
  | 'atlas'
  | 'build'
  | 'tree'
  | 'shop'
  | 'web'
  | 'documents'
  | 'builds'

export type ShellTab = {
  id: TabId
  label: TextKey
  short: TextKey
  icon: IconName
  /** Not a screen of the build: only its symbol, at the end of the band. */
  small?: true
}

export const TABS: readonly ShellTab[] = [
  { id: 'playing', label: 'playing', short: 'playing', icon: 'playing' },
  { id: 'leveling', label: 'leveling', short: 'leveling', icon: 'way' },
  { id: 'atlas', label: 'atlas', short: 'atlas', icon: 'atlas' },
  { id: 'build', label: 'build', short: 'build', icon: 'build' },
  { id: 'tree', label: 'tree', short: 'tree', icon: 'tree' },
  { id: 'shop', label: 'shop', short: 'shopShort', icon: 'improve' },
  { id: 'web', label: 'web', short: 'webShort', icon: 'browser', small: true },
  { id: 'documents', label: 'documents', short: 'documentsShort', icon: 'documents', small: true },
  { id: 'builds', label: 'myBuilds', short: 'myBuilds', icon: 'followers', small: true }
]

/** Where the app opens, and where whoever asks for a screen that is not there ends up. */
export const FIRST_TAB: TabId = 'playing'

const IN_CAMPAIGN = TABS.filter(({ id }) => id !== 'atlas')
const AFTER_CAMPAIGN = TABS.filter(({ id }) => id !== 'leveling')

/** The tabs on screen, in order. The Atlas takes the place of the leveling after the campaign. */
export function tabsShown(atlasOpen: boolean): readonly ShellTab[] {
  return atlasOpen ? AFTER_CAMPAIGN : IN_CAMPAIGN
}

/** The tab to show for the one asked: the campaign can still be seen inside the Atlas. */
export function tabHere(asked: TabId, atlasOpen: boolean): TabId {
  if (tabsShown(atlasOpen).some(({ id }) => id === asked)) {
    return asked
  }
  return asked === 'leveling' ? 'atlas' : FIRST_TAB
}
