// What the pictures of the app share: an invented build and what the main process would answer.
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import atlasEnglish from '../../../../../resources/poe2-atlas/en.json?url'
import atlasPortuguese from '../../../../../resources/poe2-atlas/pt-BR.json?url'
import type { VersionState } from '../../../../shared/poe2/app-version'
import { readAtlasPackage, type AtlasPackage } from '../../../../shared/poe2/atlas'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import {
  NO_COPIES,
  NO_VALUES,
  type CopiedListState,
  type CopiedItemCard,
  type CopiedReason,
  type LastValuesState
} from '../../../../shared/poe2/copied-item'
import type { ToGameLook, ToGameSaved } from '../../../../shared/poe2/to-game'
import type { Poe2CheckUpFinding } from '../../../../shared/poe2/engine'
import type { AdjustLine } from '../../../../shared/poe2/trade'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type { GlanceChat } from '../../../../shared/poe2/windows/glance'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useCampaign } from '../atlas/campaign'
import { buildMark, useBuild } from '../build/current-build'
import { useCopiedList } from '../copied-list/copied-list-store'
import { useCopiedItem } from '../copied-item/copied-item-store'
import type { ShoppingList } from '../../../../shared/poe2/shopping'
import { useShopping } from '../shopping/shopping-store'
import { useLastValues } from '../last-values/last-values-store'
import { useLastCopied } from '../copied-item/last-copied'
import { usePoe2Preferences, type Poe2Language } from '../preferences/preferences-store'
import { useSettingsPlace } from '../settings/settings-place'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useShellPlace } from '../shell/shell-place'
import type { TabId } from '../shell/tabs'
import { useCheckList } from '../check-up/check-list'
import { useFollowOffer } from './follow-offer'
import { markByHand, useLive } from './live-character'
import {
  PRETEND_BUILD,
  PRETEND_BUILD_WITH_UNIQUE,
  PRETEND_CHECK_UP,
  pretendStats
} from './pretend-build.fixture-data'
import { pretendDownload } from './pretend-download.fixture-data'
import { pretendMain, type MainAnswers } from './pretend-main.fixture-data'

export const number = (
  what: Extract<CopiedReason, { is: 'number' }>['what'],
  before: number,
  after: number
): CopiedReason => ({
  is: 'number',
  what,
  minion: false,
  before,
  after,
  better: after > before
})
export const CARD: CopiedItemCard = {
  id: 'item-1',
  head: { name: 'Doom Loop', base: 'Sapphire Ring', kind: 'ring', rarity: 'rare', unusable: false },
  text: 'Item Class: Rings\r\nRarity: Rare\r\nDoom Loop\r\nSapphire Ring',
  missed: [],
  result: {
    answer: 'better',
    why: null,
    of: { is: 'character', className: 'lich', level: 30 },
    alone: null,
    against: null,
    wornUnknown: null,
    place: { slot: 'Ring 2', out: null, skill: null },
    needs: [],
    reasons: [number('fire', 22, 50), number('life', 612, 667)],
    moreWorse: 0,
    also: null,
    rewardsMayCover: false,
    endPenalty: false,
    withRunes: [],
    unsure: false,
    again: [],
    unread: null,
    missed: [],
    sale: null,
    search: null
  }
}

export const useWindow = create<{ secondChat: boolean; copied: boolean }>(() => ({
  secondChat: false,
  copied: false
}))

export type Story = {
  tab?: TabId
  chatting?: boolean
  /** The choice of an AI was left for later, and no connector is here. */
  withoutAi?: boolean
  /** The buttons pressed by their words, one screen after the other. */
  walk?: readonly string[]
  /** Which part of the app is over the tabs. */
  over?: 'settings' | 'first-use'
  language?: Poe2Language
  /** How big the person has the letters of the conversation. */
  textSize?: 'normal' | 'larger'
  character?: 'build' | 'example' | 'none'
  /** Following the game is there to be turned on. */
  canFollow?: boolean
  /** The list of what is missing starts open. */
  listOpen?: boolean
  /** What the person presses once everything shows. */
  press?: readonly string[]
  /** The point the person clicks after that. */
  click?: string
  card?: CopiedItemCard | null
  /** Its lines, for who adjusts the search. */
  lines?: readonly AdjustLine[]
  copiedOn?: boolean
  /** The item was copied now, so its card is in the conversation too. */
  isNew?: boolean
  /** Whether it is looked for on the trade site; absent in a version that never asks it. */
  asksSite?: boolean
  /** The person was not told yet of what is on by itself. */
  untold?: boolean
  level?: number
  /** The game is on and tells this level. */
  gameLevel?: number
  taken?: (all: readonly number[]) => readonly number[]
  /** Wears one unique piece. */
  unique?: boolean
  secondChat?: boolean
  chat?: GlanceChat
  toGame?: ToGameLook
  toGameSaved?: ToGameSaved
  /** What main says of a later version. */
  version?: VersionState
  lastValues?: LastValuesState
  /** The items copied since the app opened. */
  copies?: CopiedListState
  /** The list of what to buy, as main keeps it. */
  shopping?: ShoppingList
  /** What the engine found lacking, in place of the usual. */
  lacks?: readonly Poe2CheckUpFinding[]
}

/** The Atlas file the app ships, with no point marked by the person. */
function pretendAtlas(): MainAnswers['poe2Atlas'] {
  const read = async (address: string): Promise<AtlasPackage> => {
    const file = readAtlasPackage(await (await fetch(address)).text())
    if (!file.ok) {
      throw new Error('The Atlas file of the app does not open')
    }
    return file.atlas
  }
  return {
    getData: async () => ({ en: await read(atlasEnglish), pt: await read(atlasPortuguese) })
  }
}

export function prepare(story: Story): void {
  const {
    language = 'pt',
    character = 'build',
    textSize = 'normal',
    card = CARD,
    copiedOn = true,
    level,
    version
  } = story
  const shown = story.unique ? PRETEND_BUILD_WITH_UNIQUE : PRETEND_BUILD
  localStorage.clear()
  window.api.fs = {
    ...window.api.fs,
    readFile: async () => {
      throw new Error('ENOENT')
    },
    writeFile: () => new Promise(() => {})
  }
  pretendMain({
    poe2Atlas: pretendAtlas(),
    poe2Build: { getCurrent: async () => (character === 'none' ? null : shown) },
    poe2Engine: {
      selectPhase: async (asked) => ({
        status: 'calculated',
        phaseKey: 'pretend',
        fromCache: false,
        stats: pretendStats(asked)
      }),
      checkUp: async () => ({
        status: 'calculated',
        phaseKey: 'pretend',
        values: { ...PRETEND_CHECK_UP, findings: story.lacks ?? PRETEND_CHECK_UP.findings }
      }),
      getTreeData: async () =>
        (await import('../../../../../resources/poe2-trees/0_4.json'))
          .default as unknown as Poe2CompactTree
    },
    poe2ToGame: {
      look: async () => story.toGame ?? null,
      save: async () => story.toGameSaved ?? { status: 'cancelled' }
    },
    poe2Shopping: { get: async () => story.shopping ?? null },
    poe2CopiedItem: { linesToAdjust: async () => story.lines ?? null },
    poe2CopiedList: { get: async () => story.copies ?? NO_COPIES },
    poe2LastValues: { get: async () => story.lastValues ?? NO_VALUES },
    poe2Version: version && { get: async () => version }
  })
  useShopping.setState({ list: story.shopping ?? null, isRead: true, failed: false })
  useLastValues.setState(story.lastValues ?? NO_VALUES)
  useCopiedList.setState({ list: story.copies ?? NO_COPIES, isOpen: false })
  pretendDownload()
  Reflect.set(window.api, 'preflight', {
    ...window.api.preflight,
    refreshAgents: async () => ({ agents: story.withoutAi ? [] : ['opencode'] }),
    detectAgents: async () => (story.withoutAi ? [] : ['opencode'])
  })
  usePoe2Preferences.setState({
    language,
    textSize,
    setupDone: story.over !== 'first-use',
    // Its own pages show it.
    readyToPlaySeen: true,
    aiLater: story.withoutAi === true && story.over !== 'first-use',
    chatOpen: story.chatting ?? false,
    character
  })
  useSettingsPlace.setState({ open: story.over === 'settings', page: 'look', menu: false })
  useCampaign.setState({ answer: story.tab === 'atlas' ? 'done' : 'not-yet' })
  const { asksSite, isNew, untold } = story
  const site = {
    ...(asksSite === undefined ? {} : { asksSite }),
    ...(untold ? { untold } : {})
  }
  useCopiedItem.setState({
    state: { on: copiedOn, broken: false, ...site, card: isNew ? card : null }
  })
  useLive.setState({
    game: story.gameLevel
      ? { level: story.gameLevel, taken: null, source: 'game-log', at: '2026-01-01T00:00:00Z' }
      : null,
    byHand: {}
  })
  useBuild.setState(
    character === 'none'
      ? { build: null, told: null, selection: null, loaded: true }
      : {
          build: shown,
          told: summariseBuild(shown),
          selection: savedSelection(shown),
          loaded: true
        }
  )
  useFollowOffer.setState({ turnOn: story.canFollow ? () => {} : null })
  useCheckList.setState({ open: story.listOpen ?? false })
  useLastCopied.setState({ card, build: buildMark(useBuild.getState()) })
  useWindow.setState({ secondChat: story.secondChat ?? false, copied: card !== null })
  useShellPlace.setState({
    tab: story.tab ?? 'playing',
    view: 'tabs',
    chatting: story.chatting ?? false
  })
  if (level || story.taken) {
    const { nodes } = PRETEND_BUILD.sets.trees[4]!
    markByHand(PRETEND_BUILD.source.importedAt, {
      level: level ?? 30,
      taken: story.taken?.(nodes) ?? null
    })
  }
}

export const Full = ({ children }: { children: React.ReactNode }): React.ReactPortal =>
  createPortal(<div style={{ position: 'fixed', inset: 0 }}>{children}</div>, document.body)
export const pause = (): Promise<void> => new Promise((done) => setTimeout(done, 900))

const buttonNamed = (label: string): HTMLElement | undefined =>
  document.querySelector<HTMLElement>(`:is([aria-label="${label}"], [title="${label}"])`) ??
  [...document.querySelectorAll('button')].find(({ textContent }) => textContent === label)

export async function clickOn({ click }: Story): Promise<void> {
  if (click) {
    // As the mouse does it: the keyboard would leave its mark on the map.
    const press = new MouseEvent('click', { bubbles: true, detail: 1 })
    document.querySelector<HTMLElement>(click)?.dispatchEvent(press)
    await pause()
  }
}

export const inApp = (story: Story): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => prepare(story),
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      prepare(story)
      await pause()
      for (const label of story.press ?? []) {
        buttonNamed(label)?.click()
        await pause()
      }
      await clickOn(story)
      for (const words of story.walk ?? []) {
        const buttons = [...document.querySelectorAll('button')]
        buttons.find((button) => button.textContent?.trim() === words)?.click()
        await pause()
      }
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
