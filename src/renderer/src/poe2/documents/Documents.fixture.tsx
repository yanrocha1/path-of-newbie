// The Documents screen in the whole app, with the conversation beside it. Everything is invented.
import type { defineFixture } from '../../component-fixtures/component-fixture'
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import { PRETEND_BUILD } from '../playing/pretend-build.fixture-data'
import { updatePreferences, type Poe2Language } from '../preferences/preferences-store'
import { openSettings, type SettingsPageId } from '../settings/settings-place'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { picturesAre } from '../pictures/picture-door'
import type { TabId } from '../shell/tabs'
import {
  CAMPAIGN,
  CHEAP,
  madeUpGuides,
  MECHANIC,
  OLD_WORDS,
  OPENED,
  PIECE,
  realPicture,
  SAME_TWICE,
  SIGNS
} from './made-up-guides.fixture-data'
import { forgetDocuments, useDocuments, type KeptDocument } from './documents-store'
import { tellPages, type Made } from './made-up-talk.fixture-data'
import {
  beingMade,
  COMING,
  madeUpList,
  neverMade,
  stoppedHalfway,
  UNSURE,
  unsureOne
} from './made-up-list.fixture-data'

type Story = {
  documents?: () => readonly KeptDocument[]
  open?: string
  language?: Poe2Language
  spoilers?: boolean
  hasNews?: boolean
  /** What the sites answer: what is in the repository, or nothing at all. */
  pictures?: 'here' | 'none'
  tab?: TabId
  /** Pressed one after the other, by what finds them on the page. */
  press?: readonly string[]
  /** The page of the settings opened over it. */
  page?: SettingsPageId
  /** How far the page is scrolled. */
  down?: number
  /** The cards in the conversation, by document. */
  cards?: readonly Made[]
}

const TALK = {
  pt: ['Monta um guia de mentira da trilha inventada?', 'Pronto. Deixei tudo em uma página.'],
  en: ['Can you make a pretend guide of the made-up trail?', 'Done. It is all in one page.']
} as const
const pause = (ms = 300): Promise<void> => new Promise((done) => setTimeout(done, ms))

function shown(story: Story = {}): ReturnType<typeof defineFixture> {
  const { language = 'pt', documents = () => madeUpList(3, language), tab = 'documents' } = story
  const [asked, answer] = TALK[language]
  return scene({
    language,
    character: PRETEND_BUILD,
    side: story.cards ? 'chat' : 'tabs',
    tab,
    talk: [
      ['person', asked],
      ['ai', answer]
    ],
    ...(story.cards && { tells: tellPages(story.cards) }),
    after: async (frame) => {
      updatePreferences({ spoilers: story.spoilers ?? false })
      pretendAlso({
        poe2Pictures: {
          get: async (key) => (story.pictures === 'none' ? null : realPicture(key))
        }
      })
      picturesAre(true)
      forgetDocuments()
      useDocuments.setState({ documents: documents(), open: story.open ?? null })
      await pause()
      if (story.hasNews) {
        useDocuments.setState({ hasNews: true })
      }
      for (const one of story.press ?? []) {
        frame.querySelector<HTMLElement>(one)?.click()
        await pause()
      }
      if (story.page) {
        openSettings(story.page)
        await pause(600)
        frame.ownerDocument.querySelector('ul.list-disc')?.scrollIntoView({ block: 'center' })
      }
      if (story.down) {
        frame.querySelector('.docs-room')?.scrollTo(0, story.down)
        await pause()
      }
    }
  })
}

const TRAIL = 'doc-00000001'
const BENCH = 'doc-00000002'

export const empty = shown({ documents: () => [] })
export const emptyEnglish = shown({ documents: () => [], language: 'en' })
export const three = shown()
export const threeEnglish = shown({ language: 'en' })
export const twelve = shown({ documents: () => madeUpList(12) })
export const removed = shown({
  documents: () => madeUpList(12),
  press: ['.docs-list li:nth-child(2) .docs-remove']
})
export const steps = shown({ open: TRAIL })
export const stepsLower = shown({ open: TRAIL, down: 620 })
export const stepsSecondTab = shown({ open: TRAIL, press: ['.doc-menu button:nth-child(2)'] })
export const stepsHiddenTab = shown({ open: TRAIL, press: ['.doc-menu button:nth-child(3)'] })
export const stepsSpoilers = shown({ open: TRAIL, spoilers: true, down: 620 })
export const stepsEnglish = shown({ open: TRAIL, language: 'en' })
export const bench = shown({ open: BENCH })
export const benchLower = shown({ open: BENCH, down: 700 })
const guides = (language?: Poe2Language) => () => madeUpGuides(language)
export const campaign = shown({ documents: guides(), open: CAMPAIGN })
export const campaignSpoilers = shown({ documents: guides(), open: CAMPAIGN, spoilers: true })
export const mechanic = shown({ documents: guides(), open: MECHANIC })
export const mechanicSpoilers = shown({ documents: guides(), open: MECHANIC, spoilers: true })
export const mechanicLower = shown({ documents: guides(), open: MECHANIC, down: 1100 })
export const mechanicNoPictures = shown({
  documents: guides(),
  open: MECHANIC,
  spoilers: true,
  pictures: 'none'
})
export const piece = shown({ documents: guides(), open: PIECE })
export const pieceEnglish = shown({ documents: guides('en'), open: PIECE, language: 'en' })
export const oldWords = shown({ documents: guides(), open: OLD_WORDS })
export const signs = shown({ documents: guides(), open: SIGNS })
export const sameTwice = shown({ documents: guides(), open: SAME_TWICE, spoilers: true })
export const opened = shown({ documents: guides(), open: OPENED })
export const cheap = shown({ documents: guides(), open: CHEAP })
export const making = shown({
  documents: () => [beingMade(), ...madeUpList(2)],
  open: COMING,
  down: 240
})
export const makingInList = shown({ documents: () => [beingMade(), ...madeUpList(2)] })
export const stopped = shown({ documents: () => [stoppedHalfway()], open: COMING })
export const failed = shown({ documents: () => [neverMade()], open: COMING })
export const unsure = shown({ documents: () => [unsureOne()], open: UNSURE })
export const withNews = shown({ tab: 'leveling', hasNews: true })
export const withNewsEnglish = shown({ tab: 'leveling', hasNews: true, language: 'en' })
export const withoutNews = shown({ tab: 'leveling' })
const MADE = [
  [TRAIL, 'A trilha inventada'],
  [COMING, 'A trilha inventada'],
  ['doc-000000e0', 'Um guia que saiu com ||Nome Inventado||']
] as const
const withCards = () => [beingMade(), ...madeUpList(3)]
export const cards = shown({ documents: withCards, cards: MADE })
export const cardsSpoilers = shown({ documents: withCards, cards: MADE, spoilers: true })
export const cardStopped = shown({
  documents: () => [stoppedHalfway()],
  cards: [[COMING, 'A trilha inventada']]
})
export const saved = shown({ open: TRAIL, press: ['.docs-tools button:nth-child(3)'] })
export const exampleSent = shown({ documents: () => [], press: ['.docs-none button'] })
export const forgets = shown({ page: 'data' })
