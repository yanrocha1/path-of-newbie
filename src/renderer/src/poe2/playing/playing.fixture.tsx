// The Playing tab, the second screen and the mini window with an invented build.
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { LIVE_OFF } from '../../../../shared/poe2/live'
import type { GlanceChat } from '../../../../shared/poe2/windows/glance'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useBuild } from '../build/current-build'
import { useLive as useLog } from '../live/live-store'
import { Fed, QUIET } from './pretend-window.fixture-data'
import { CARD, clickOn, Full, inApp, pause, prepare, type Story } from './pretend-app.fixture-data'
import { ONE_LEVEL, tellLevel } from './level-news.fixture-data'
import { PRETEND_BUILD } from './pretend-build.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'

const CHAT: GlanceChat = {
  status: 'idle',
  id: 'chat-pretend',
  title: 'Anel com resistência a dano de fogo',
  question: 'Onde eu acho um anel com resistência a dano de fogo?',
  answer:
    'Procure um **Ruby Ring**: ele já vem com resistência a dano de fogo.\n\n- Olhe primeiro nos vendedores da cidade.\n- Se nada servir, use a aba O que melhorar.',
  problem: null
}
const inWindow = (view: 'second' | 'mini', story: Story, more?: () => void) =>
  defineFixture({
    setup: () => {
      prepare(story)
      more?.()
    },
    interact: async () => {
      await pause()
      await clickOn(story)
    },
    render: () => (
      <Full>
        <Fed
          view={view}
          chat={story.chat ?? QUIET}
          card={story.card === undefined ? CARD : story.card}
        />
      </Full>
    )
  })

/** One point elsewhere, and two of the build's still missing in the middle. */
const wandered = (all: readonly number[]): readonly number[] => [
  ...all.slice(0, 30),
  ...all.slice(31, 33),
  44871
]

export const tab = inApp({})
export const tabUnique = inApp({ unique: true, level: 30 })
export const tabFollowing = inApp({ gameLevel: 30 })
export const tabStageNear = inApp({ gameLevel: 43, card: null })
export const tabEnglish = inApp({ language: 'en' })
export const tabExample = inApp({ character: 'example', card: null, copiedOn: false })
export const tabWandered = inApp({ taken: wandered, level: 33 })
export const tabAllTaken = inApp({ level: 100 })
export const second = inWindow('second', {})
export const secondFollowing = inWindow('second', { gameLevel: 30 })
export const secondTalking = inWindow('second', { secondChat: true, chat: CHAT })
export const mini = inWindow('mini', { card: null, chat: CHAT })
export const miniItem = inWindow('mini', { chat: CHAT })

/** The person marked the points, so the app is sure of them. */
const sure = (all: readonly number[]): readonly number[] => [
  ...all.slice(0, 33),
  ...all.slice(-4, -2)
]
export const tabSure = inApp({ taken: sure })
export const tabFar = inApp({ taken: sure, press: ['Diminuir', 'Diminuir', 'Diminuir'] })
export const tabNear = inApp({ taken: sure, press: ['Aumentar', 'Aumentar'] })
export const tabNotFollowing = inApp({ canFollow: true })
export const tabWithoutBuild = inApp({ character: 'none', card: null })
export const secondSure = inWindow('second', { taken: sure })
/** The last of the points ahead with a number, and with it those that lead to it. */
const FIFTH = '.pl-spot[aria-label^="5:"]'
export const tabClicked = inApp({ taken: sure, click: FIFTH })
export const secondClicked = inWindow('second', { taken: sure, click: FIFTH })
/** One near the end of the way: the points it held go with it. */
export const treeUnclicked = inApp({
  tab: 'tree',
  taken: sure,
  language: 'en',
  click: '.point-keys [aria-pressed="true"]'
})

const levelUp = (): void =>
  tellLevel(ONE_LEVEL, 22, PRETEND_BUILD.sets.trees[4]!.nodes.slice(1, 21))
export const secondLevel = inWindow('second', { card: null }, levelUp)
/** Nothing of it goes over the game. */
export const miniLevel = inWindow('mini', { card: null, chat: CHAT }, levelUp)

/** The build of a guide just came, finished, and the game never told of its character. */
const notSeen = (): void => {
  const { sets, character } = PRETEND_BUILD
  const [tree, items, skills] = [sets.trees.at(-1)!, sets.items.at(-1)!, sets.skills.at(-1)!]
  const build = {
    ...PRETEND_BUILD,
    character: { ...character, level: 92 },
    sets: {
      ...sets,
      activeTreeIndex: 1,
      activeItemSetId: items.id,
      activeSkillSetId: skills.id,
      trees: [{ ...tree, index: 1 }],
      items: [items],
      skills: [skills]
    }
  }
  const state = { ...LIVE_OFF, on: true, saidBuild: 'invented' }
  pretendAlso({
    poe2Build: { getCurrent: async () => build },
    poe2Live: { get: async () => state }
  })
  useBuild.setState({ build, selection: savedSelection(build), loaded: true })
  useLog.setState({ state })
}
const notSeenInApp = (story: Story) => {
  const setup = (): void => {
    prepare({ card: null, ...story })
    notSeen()
  }
  return defineFixture({
    setup,
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      setup()
      await pause()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}
export const tabNotSeen = notSeenInApp({})
export const tabNotSeenEnglish = notSeenInApp({ language: 'en' })
export const treeNotSeen = notSeenInApp({ tab: 'tree' })
export const secondNotSeen = inWindow('second', { card: null }, notSeen)
export const miniNotSeen = inWindow('mini', { card: null }, notSeen)
