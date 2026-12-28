// The app while the game is open: the person's own tree, their pieces, what they copied, and what the
// app asks. Two invented characters, so that each thing shows whose it is.
import treeNow from '../../../../../resources/poe2-trees/1_0.json?url'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { Poe2Build } from '../../../../shared/poe2/build'
import {
  LIVE_OFF,
  NO_PIECES,
  type LiveState,
  type OwnNumbers,
  type OwnPieces
} from '../../../../shared/poe2/live'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { startBring } from '../bring/bring-store'
import { useBuild } from '../build/current-build'
import { useCopiedItem } from '../copied-item/copied-item-store'
// oxlint-disable-next-line no-restricted-imports -- invented data for this proof page, not a page itself.
import { copiedCard } from '../copied-item/copied-item.fixture'
import { pretendStats } from '../playing/pretend-build.fixture-data'
import { Full, inApp, pause, prepare, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useSettingsPlace, type SettingsPageId } from '../settings/settings-place'
import { Poe2Shell } from '../shell/Poe2Shell'
import { inventedWitch } from '../tree/invented-build.test-fixture'
import { useLive } from './live-store'
import { useOwnNumbers } from './own-numbers-store'
import { useOwnPieces } from './own-pieces-store'

type Playing = {
  readonly state?: Partial<LiveState>
  readonly pieces?: Partial<OwnPieces>
  readonly copied?: CopiedItemCard
  readonly press?: readonly string[]
}

const WITCH = { id: 'witch', className: 'lich', level: 41, points: 44 } as const
const MONK = { id: 'monk', className: 'invoker', level: 28, points: 27 } as const
const WORN: OwnPieces['worn'] = [
  { slot: 'Weapon 1', name: 'Doom Chant', base: null, kind: 'wand', rarity: 'rare' },
  { slot: 'Helmet', name: 'Grim Veil', base: null, kind: 'helmet', rarity: 'rare' },
  { slot: 'Ring 1', name: 'Sapphire Ring', base: null, kind: 'ring', rarity: 'magic' }
]
const PIECES: OwnPieces = {
  ...NO_PIECES,
  worn: WORN,
  canUndo: true,
  whose: 'character',
  character: WITCH.id,
  everyone: WORN.length
}
const NUMBERS: OwnNumbers = {
  status: 'calculated',
  stats: pretendStats({ spec: 1, itemSet: 1, skillSet: 1 }),
  ownPieces: WORN.length,
  unread: [],
  withoutAscendancy: false,
  progress: 'end'
}

const readTree = async (): Promise<Poe2CompactTree> => (await fetch(treeNow)).json()

function show(story: Story, playing: Playing, tree: Poe2CompactTree | null): void {
  prepare(story)
  const build: Poe2Build | null = tree && inventedWitch(tree, 95)
  const state: LiveState = {
    ...LIVE_OFF,
    on: true,
    ai: 'on',
    className: WITCH.className,
    character: {
      level: WITCH.level,
      taken: build?.sets.trees[1]?.nodes.slice(0, -5) ?? null,
      source: 'game-log',
      at: '2026-01-01T00:00:00Z'
    },
    characters: [WITCH, MONK],
    ...playing.state
  }
  const pieces = { ...PIECES, ...playing.pieces }
  const copied = { on: true, broken: false, card: playing.copied ?? null }
  pretendAlso({
    poe2Live: {
      get: async () => state,
      getPieces: async () => pieces,
      numbers: async () => NUMBERS
    },
    poe2CopiedItem: { get: async () => copied },
    ...(tree ? { poe2Engine: { getTreeData: async () => tree } } : {}),
    ...(build ? { poe2Build: { getCurrent: async () => build } } : {})
  })
  useCopiedItem.setState({ state: copied, seen: null })
  // Their answers were already read, before the tree was there.
  useLive.setState({ state, seenTrouble: null })
  useOwnPieces.setState({ pieces, later: null, seenChange: null })
  if (build) {
    const told = summariseBuild(build)
    useBuild.setState({ build, told, selection: savedSelection(build), loaded: true })
    usePoe2Preferences.setState({ build: told.key })
  }
}

const withGame = (story: Story, playing: Playing = {}): ReturnType<typeof defineFixture> => {
  let tree: Poe2CompactTree | null = null
  return defineFixture({
    setup: () => {
      const none = { of: null, numbers: null }
      useOwnNumbers.setState({ 1: none, 2: none })
      show(story, playing, null)
    },
    interact: async () => {
      tree = await readTree()
      show(story, playing, tree)
      await pause()
      show(story, playing, tree)
      // The own numbers wait a moment before they are measured.
      await pause()
      await pause()
      for (const words of playing.press ?? []) {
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
}

export const ownTree = withGame({ tab: 'tree' })
export const ownTreeEnglish = withGame({ tab: 'tree', language: 'en' })
export const ownTreeChangingOwner = withGame({ tab: 'tree' }, { press: ['Trocar'] })
export const ownTreeCorrecting = withGame({ tab: 'tree' }, { press: ['Corrigir'] })
export const buildTree = withGame({ tab: 'tree' }, { press: ['Destino'] })
export const checkPieces = withGame({ tab: 'tree' }, { press: ['Conferir minhas peças'] })
export const notFollowed = withGame({ tab: 'tree' }, { state: { on: false, character: null } })
export const askToFollow = withGame(
  { tab: 'tree' },
  { state: { on: false, character: null }, press: ['Acompanhar o jogo'] }
)

const TEXT = 'Item Class: Rings\r\nRarity: Rare\r\nDoom Loop\r\nSapphire Ring'
const card = (result: Parameters<typeof copiedCard>[0]): CopiedItemCard => ({
  ...copiedCard(result),
  text: TEXT
})
const number = (what: 'fire' | 'life' | 'cold', before: number, after: number) =>
  ({ is: 'number', what, minion: false, before, after, better: after > before }) as const
export const copiedBetter = withGame(
  { level: 30 },
  { copied: card({ reasons: [number('fire', 22, 50), number('life', 612, 667)] }) }
)
export const copiedTradeOff = withGame(
  { level: 30 },
  {
    copied: card({
      answer: 'trade-off',
      reasons: [number('fire', 22, 50), number('life', 667, 612), number('cold', 40, 12)],
      moreWorse: 2
    })
  }
)
export const copiedWhere = withGame(
  { level: 30 },
  { copied: card({ reasons: [number('fire', 22, 50)] }), press: ['Estou usando'] }
)

export const askWhichCharacter = withGame(
  {},
  {
    state: {
      character: null,
      question: { id: 'q', isSwitch: false, options: [WITCH, MONK] }
    }
  }
)
export const askWhosePieces = withGame(
  {},
  { pieces: { worn: [], unclaimed: { id: 'old', worn: WORN } } }
)
export const characterChanged = withGame(
  {},
  {
    state: { switched: { id: 's', from: MONK.id, to: WITCH.id } },
    pieces: { strayed: { from: MONK.id, to: WITCH.id, worn: WORN } }
  }
)
export const askToTellAi = withGame({}, { state: { ai: 'unasked' } })
export const stopped = withGame({}, { state: { trouble: 'wrong-folder' } })

const settings = (page: SettingsPageId): ReturnType<typeof defineFixture> =>
  defineFixture({
    ...inApp({ over: 'settings' }),
    interact: async () => {
      await pause()
      show({ over: 'settings' }, {}, null)
      useSettingsPlace.setState({ page })
      await pause()
    }
  })
export const settingsGeneral = settings('general')
export const settingsShortcuts = settings('shortcuts')
export const settingsVoice = settings('voice')
export const settingsAgent = settings('agent')
export const settingsAccounts = settings('accounts')
export const settingsFolders = settings('folders')
export const settingsProfile = settings('profile')
export const settingsCharacter = settings('character')
export const settingsData = settings('data')
export const settingsAbout = settings('about')

export const bringBuild = defineFixture({
  ...inApp({ character: 'none', card: null }),
  interact: async () => {
    await pause()
    prepare({ character: 'none', card: null })
    startBring()
    await pause()
  }
})
