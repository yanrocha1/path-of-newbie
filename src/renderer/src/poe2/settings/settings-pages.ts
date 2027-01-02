import {
  Bell,
  Bot,
  CircleUserRound,
  Database,
  FolderLock,
  Funnel,
  Info,
  Keyboard,
  Mic,
  NotebookText,
  Palette,
  Shirt,
  SlidersHorizontal,
  UserRoundCog,
  type LucideIcon
} from 'lucide-react'
import type { TextKey } from '../i18n/use-text'
import type { SettingsPageId } from './settings-place'

export type SettingsPageEntry = {
  id: SettingsPageId
  title: TextKey
  about: TextKey
  icon: LucideIcon
  /** The rows of the page, for the search. */
  rows: readonly TextKey[]
}

/** A new page is an entry here, its id and its component. */
export const SETTINGS_GROUPS: readonly {
  title: TextKey
  pages: readonly SettingsPageEntry[]
}[] = [
  {
    title: 'setGroupApp',
    pages: [
      {
        id: 'general',
        title: 'setGeneral',
        about: 'setGeneralAbout',
        icon: SlidersHorizontal,
        rows: [
          'readyOpen',
          'prefLanguage',
          'gameLanguage',
          'gameTexts',
          'secondScreen',
          'setHideSpoilers',
          'campaign',
          'setCopied',
          'wholeOpens',
          'overOn',
          'setAsksSite'
        ]
      },
      {
        id: 'filter',
        title: 'setFilter',
        about: 'setFilterAbout',
        icon: Funnel,
        rows: ['filterOn']
      },
      {
        id: 'notices',
        title: 'setNotices',
        about: 'setNoticesAbout',
        icon: Bell,
        rows: ['noticesLast', 'setVendors']
      },
      {
        id: 'look',
        title: 'setLook',
        about: 'setLookAbout',
        icon: Palette,
        rows: ['setChatText', 'setZoom', 'setPictures', 'artTitle', 'setMotionShow']
      },
      {
        id: 'shortcuts',
        title: 'setShortcuts',
        about: 'setShortcutsAbout',
        icon: Keyboard,
        rows: ['keyAsk', 'keyFindInChat', 'keyText', 'keySettings', 'keyClose', 'keyTabs', 'keyWeb']
      },
      {
        id: 'voice',
        title: 'setVoice',
        about: 'setVoiceAbout',
        icon: Mic,
        rows: ['voiceModel']
      }
    ]
  },
  {
    title: 'setGroupAi',
    pages: [
      {
        id: 'agent',
        title: 'setAgent',
        about: 'setAgentAbout',
        icon: Bot,
        rows: ['agentFace', 'agentName', 'agentStyle', 'suggestNext', 'aboutMe']
      },
      {
        id: 'accounts',
        title: 'setAccounts',
        about: 'setAccountsAbout',
        icon: UserRoundCog,
        rows: ['aiInUse', 'usageLimits']
      },
      {
        id: 'folders',
        title: 'setFolders',
        about: 'setFoldersAbout',
        icon: FolderLock,
        rows: ['accessNewChats', 'gameFilesTitle', 'accessClosedLabel']
      }
    ]
  },
  {
    title: 'setGroupYou',
    pages: [
      {
        id: 'profile',
        title: 'setProfile',
        about: 'setProfileAbout',
        icon: CircleUserRound,
        rows: ['nickname', 'myCharacters']
      },
      {
        id: 'notebook',
        title: 'notebook',
        about: 'notebookAbout',
        icon: NotebookText,
        rows: ['notebookTitle', 'notesAlone', 'learnPast', 'asksTitle']
      },
      {
        id: 'character',
        title: 'setCharacter',
        about: 'setCharacterAbout',
        icon: Shirt,
        rows: ['bringAnother', 'useExample', 'setToGame']
      }
    ]
  },
  {
    title: 'setGroupMore',
    pages: [
      {
        id: 'data',
        title: 'setData',
        about: 'setDataAbout',
        icon: Database,
        rows: [
          'dataFolder',
          'setCount',
          'removeBuild',
          'forgetMe',
          'deleteChats',
          'leaveSites',
          'redoSetup',
          'resetSettings'
        ]
      },
      {
        id: 'about',
        title: 'setAbout',
        about: 'setAboutAbout',
        icon: Info,
        rows: [
          'aboutBroke',
          'setVersion',
          'setNewVersion',
          'termsOfUse',
          'setLicenses',
          'gameNotice'
        ]
      }
    ]
  }
]

/** What a setting was called before, which people still type. */
const OLD_NAMES: Partial<Record<TextKey, TextKey>> = {
  readyOpen: 'oldReady',
  overOn: 'oldOver',
  setAsksSite: 'oldAsksSite',
  setAgent: 'oldAgent',
  agentFace: 'oldFace',
  agentStyle: 'oldStyle',
  aboutMe: 'oldAboutMe',
  notebook: 'oldNotebook',
  notebookTitle: 'oldNotes',
  notesAlone: 'oldNotesAlone',
  asksTitle: 'oldPhrases',
  bringAnother: 'oldBring',
  removeBuild: 'oldRemove',
  setCount: 'oldCount'
}

/** Words people type that the setting itself does not say. */
const OTHER_WORDS: Partial<Record<TextKey, TextKey>> = {
  setCopied: 'findCopied',
  setAsksSite: 'findAsksSite',
  setNewVersion: 'findVersion',
  filterOn: 'findFilter',
  noticesLast: 'findNotices',
  setZoom: 'findZoom',
  setPictures: 'findPictures',
  setMotionShow: 'setMotion',
  setChatText: 'findText',
  setAccounts: 'findAccounts',
  suggestNext: 'findSuggest',
  notebook: 'findNotebook',
  setCount: 'findCount',
  forgetMe: 'findForget',
  deleteChats: 'findDelete',
  accessNewChats: 'findAccess',
  leaveSites: 'findSites'
}

export const SETTINGS_PAGES: readonly SettingsPageEntry[] = SETTINGS_GROUPS.flatMap(
  (group) => group.pages
)

export type SettingsFind = { page: SettingsPageEntry; row: TextKey | null }

function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Pages and rows whose words have what was typed; accents and capitals do not matter. A row in
 *  `absent` is not on its page now, so the search does not lead there. */
export function findSettings(
  typed: string,
  t: (key: TextKey) => string,
  absent: readonly TextKey[] = []
): SettingsFind[] {
  const words = plain(typed).split(/\s+/).filter(Boolean)
  if (words.length === 0) {
    return []
  }
  const matches = (...keys: TextKey[]): boolean => {
    const text = plain(
      keys
        .flatMap((key) => [key, OTHER_WORDS[key] ?? [], OLD_NAMES[key] ?? []].flat())
        .map((key) => t(key))
        .join(' ')
    )
    return words.every((word) => text.includes(word))
  }
  return SETTINGS_PAGES.flatMap((page) => [
    ...(matches(page.title, page.about) ? [{ page, row: null }] : []),
    ...page.rows
      .filter((row) => !absent.includes(row) && matches(row))
      .map((row) => ({ page, row }))
  ])
}
