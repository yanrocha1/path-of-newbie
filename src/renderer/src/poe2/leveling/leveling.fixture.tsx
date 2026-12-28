// The Leveling tab in the whole app. Marks, options and spoilers answer to the click.
import type { defineFixture } from '../../component-fixtures/component-fixture'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import { useAtlasData } from '../atlas/atlas-data'
import { useCampaign } from '../atlas/campaign'
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import { markByHand } from '../playing/live-character'
import { PRETEND_BUILD } from '../playing/pretend-build.fixture-data'
import { pause } from '../playing/pretend-app.fixture-data'
import {
  updatePreferences,
  type LevelingView,
  type Poe2Language
} from '../preferences/preferences-store'
import { showAtlasPart } from './atlas-part'
import { useLeveling } from './leveling-store'
import { pretendLeveling, type PretendLeveling } from './pretend-leveling.fixture-data'

type Story = PretendLeveling & {
  language?: Poe2Language
  spoilers?: boolean
  view?: LevelingView
  level?: number
  /** Pressed one after the other, by what finds them on the page. */
  press?: readonly string[]
}

const TALK = {
  pt: [
    'Trouxe o guia da minha Lich. Monta o leveling?',
    'Pronto. São seis atos e o começo do endgame.'
  ],
  en: [
    'I brought the guide of my Lich. Can you set up the leveling?',
    'Done. Six acts and the early endgame.'
  ]
} as const

function shown(story: Story): ReturnType<typeof defineFixture> {
  const { language = 'pt', spoilers = false, view = 'road' } = story
  const { level = 24, over = false, press = [] } = story
  const [asked, answer] = TALK[language]
  const isNew = story.none || story.automatic
  const told = (): void => {
    updatePreferences({ spoilers, levelingView: view })
    markByHand(PRETEND_BUILD.source.importedAt, { level, taken: null })
    useCampaign.setState({ answer: over ? 'done' : 'not-yet' })
    useAtlasData.setState({ atlas: madeUpAtlas(), pointsRead: true })
    showAtlasPart('road')
  }
  return scene({
    language,
    character: PRETEND_BUILD,
    side: 'tabs',
    tab: 'leveling',
    main: { poe2Leveling: pretendLeveling(story) },
    ...(isNew
      ? { selection: { kind: 'new' } }
      : {
          talk: [
            ['person', asked],
            ['ai', answer]
          ]
        }),
    after: async () => {
      useLeveling.setState({ failed: false })
      told()
      await pause()
      for (const one of press) {
        document.querySelector<HTMLElement>(one)?.click()
        await pause()
      }
    }
  })
}

export const act2 = shown({})
export const act2English = shown({ language: 'en' })
export const act2Spoilers = shown({ spoilers: true })
export const act4 = shown({ act: 4, done: 6, level: 50, left: ['a1-vida', 'a3-spirit'] })
export const act4Spoilers = shown({ act: 4, done: 6, level: 50, spoilers: true })
export const choice = shown({ act: 3, done: 2, level: 36 })
export const leftOpen = shown({
  act: 4,
  done: 6,
  level: 50,
  left: ['a1-vida', 'a3-spirit'],
  press: ['.lv-left > button']
})
export const chosen = shown({ press: ['[data-step="s2"]'] })
export const otherAct = shown({ press: ['.lv-acts button:nth-child(4)'] })
export const automatic = shown({ automatic: true, act: 5, done: 1, level: 55 })
export const none = shown({ none: true })
export const atlasRoad = shown({ act: 7, done: 1, over: true, level: 66, left: ['a3-fogo'] })
export const atlasReview = shown({
  act: 7,
  done: 1,
  over: true,
  level: 66,
  press: ['.lv-acts button:nth-child(3)']
})

// The most an act has to say at once.
const CROWDED = {
  act: 3,
  done: 3,
  level: 32,
  left: ['a1-vida', 'a1-spirit'],
  crowded: true
} as const
export const crowded = shown(CROWDED)
export const crowdedSupport = shown({ ...CROWDED, press: ['[data-step="cs0"]'] })
export const crowdedPiece = shown({ ...CROWDED, press: ['[data-step="ci1"]'] })
export const crowdedPieceEnglish = shown({
  ...CROWDED,
  language: 'en',
  press: ['[data-step="ci1"]']
})
export const crowdedPoints = shown({ ...CROWDED, press: ['[data-step="cp0"]'] })
export const crowdedSpoilers = shown({ ...CROWDED, done: 0, spoilers: true })
export const choiceEnglish = shown({ act: 3, done: 2, level: 36, language: 'en' })
export const act4English = shown({ act: 4, done: 6, level: 50, spoilers: true, language: 'en' })

// The same plans as a list.
const MIDDLE = { act: 4, done: 6, level: 50, left: ['a1-vida', 'a3-spirit'], view: 'list' } as const
export const listBeginning = shown({ act: 1, done: 0, level: 1, view: 'list' })
export const listMiddle = shown(MIDDLE)
export const listEnglish = shown({ ...MIDDLE, language: 'en' })
export const listActOpen = shown({
  ...MIDDLE,
  press: ['[data-act="3"] .ll-fold', '.lv-acts button:nth-child(3)']
})
export const listSpoilers = shown({ ...MIDDLE, spoilers: true })
export const listCrowded = shown({ ...CROWDED, view: 'list' })
export const listAutomatic = shown({ automatic: true, act: 5, done: 1, level: 55, view: 'list' })
export const listOver = shown({
  act: 7,
  done: 1,
  over: true,
  level: 66,
  left: ['a3-fogo'],
  view: 'list'
})

/** The game wrote the points down, and the app marked them. */
const BY_ITSELF = {
  seen: ['a1-pontos-1', 'a1-pontos-2', 'a2-pontos-1'],
  press: ['[data-step="bonus/a2-pontos-1"]']
} as const
export const byItself = shown(BY_ITSELF)
export const byItselfEnglish = shown({ ...BY_ITSELF, language: 'en' })
