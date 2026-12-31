// The Leveling tab as the app makes it alone, from invented files of one, four and seven phases.
import type { defineFixture } from '../../component-fixtures/component-fixture'
import {
  makePlan,
  NO_EDITS,
  NOBODY,
  withWritten,
  type BuildActs,
  type LevelingEdits,
  type Poe2LevelingApi
} from '../../../../shared/poe2/leveling'
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import { markByHand } from '../playing/live-character'
import { pause } from '../playing/pretend-app.fixture-data'
import { PRETEND_BUILD } from '../playing/pretend-build.fixture-data'
import {
  updatePreferences,
  type LevelingView,
  type Poe2Language
} from '../preferences/preferences-store'
import made from './made-from-files.fixture-data.json'

const WHO = {
  one: { className: 'Witch', ascendancy: 'Lich' },
  four: { className: 'Sorceress', ascendancy: 'Stormweaver' },
  late: { className: 'Sorceress', ascendancy: 'Stormweaver' },
  seven: { className: 'Warrior', ascendancy: 'Titan' }
} as const

/** What an AI wrote for one act of the build of four phases. */
const BY_AI: LevelingEdits = withWritten(
  NO_EDITS,
  {
    acts: {
      4: {
        skills: [
          {
            gem: 'Comet',
            level: 45,
            instead: 'Spark',
            why: { pt: 'Acerta grupos inteiros.', en: 'Hits whole groups.' },
            supports: []
          }
        ]
      }
    },
    choices: {}
  },
  false
)

type Story = {
  build: keyof typeof WHO
  level: number
  /** Bonuses the person marked. */
  done?: readonly string[]
  ai?: boolean
  language?: Poe2Language
  spoilers?: boolean
  view?: LevelingView
  press?: readonly string[]
}

function apiOf({ build, level, done = [], ai = false }: Story): Poe2LevelingApi {
  let steps: Record<string, boolean> = Object.fromEntries(done.map((id) => [id, true]))
  let options: Record<string, string> = {}
  let isOwn = false
  const { guide, begins } = made[build]
  const get: Poe2LevelingApi['get'] = async () =>
    makePlan({
      build,
      path: '',
      guide: guide as unknown as BuildActs,
      begins,
      edits: ai ? (isOwn ? withWritten(BY_AI, { acts: {}, choices: {} }, true) : BY_AI) : NO_EDITS,
      marks: { version: 1, steps, options },
      person: { ...NOBODY, level },
      said: null
    })
  return {
    get,
    mark: async (step, isDone) => {
      steps = { ...steps, [step]: isDone }
      return true
    },
    choose: async (step, option) => {
      steps = { ...steps, [step]: true }
      options = option === null ? {} : { ...options, [step]: option }
      return true
    },
    useOwn: async (own) => {
      isOwn = own
      return true
    },
    readCampaign: async () => ({ answer: null, whose: '', isNew: false }),
    sayCampaign: async () => true,
    onChanged: () => () => {}
  }
}

function shown(story: Story): ReturnType<typeof defineFixture> {
  const { build, level, language = 'pt', spoilers = false, view = 'road', press = [] } = story
  const character = { ...PRETEND_BUILD.character, ...WHO[build] }
  return scene({
    language,
    character: { ...PRETEND_BUILD, character },
    side: 'tabs',
    tab: 'leveling',
    main: { poe2Leveling: apiOf(story) },
    selection: { kind: 'new' },
    after: async () => {
      updatePreferences({ spoilers, levelingView: view })
      markByHand(PRETEND_BUILD.source.importedAt, { level, taken: null })
      await pause()
      for (const one of press) {
        document.querySelector<HTMLElement>(one)?.click()
        await pause()
      }
    }
  })
}

const ACT_1 = ['a1-frio', 'a1-pontos-1', 'a1-spirit', 'a1-pontos-2', 'a1-vida']
const ACT_2 = ['a2-pontos-1', 'a2-charm', 'a2-pontos-2', 'a2-raio']
const ACT_3 = ['a3-pontos-1', 'a3-veneno', 'a3-fogo', 'a3-spirit', 'a3-pontos-2']
const bonuses = (...acts: readonly string[][]): readonly string[] => [
  ...acts.flat().map((id) => `bonus/${id}`),
  'ascendancy/2',
  'ascendancy/4'
]
const FOUR: Story = { build: 'four', level: 46, done: bonuses(ACT_1, ACT_2, ACT_3) }
const SEVEN: Story = { build: 'seven', level: 26, done: bonuses(ACT_1) }

export const onePhase = shown({ build: 'one', level: 3 })
export const onePhaseEnglish = shown({ build: 'one', level: 3, language: 'en' })
export const onePhaseList = shown({ build: 'one', level: 3, view: 'list' })
export const fourPhases = shown(FOUR)
export const fourPhasesEnglish = shown({ ...FOUR, language: 'en' })
export const fourPhasesList = shown({ ...FOUR, view: 'list' })
export const fourPhasesListEnglish = shown({ ...FOUR, view: 'list', language: 'en' })
export const fourPhasesSpoilers = shown({
  ...FOUR,
  spoilers: true,
  press: ['[data-step="bonus/a4-mana"]']
})
/** The new main skill is of the phase, and the game does not let them use it yet. */
const LATE: Story = { build: 'late', level: 32, done: bonuses(ACT_1, ACT_2) }
export const skillToCome = shown(LATE)
export const skillToComeEnglish = shown({ ...LATE, language: 'en' })
export const skillToComeList = shown({ ...LATE, view: 'list' })
export const sevenPhases = shown(SEVEN)
export const sevenPhasesPoints = shown({ ...SEVEN, press: ['[data-step="points/3"]'] })
export const sevenPhasesList = shown({ ...SEVEN, view: 'list' })
export const sevenPhasesOtherAct = shown({ ...SEVEN, press: ['.lv-acts button:nth-child(4)'] })
export const aiLeveling = shown({ ...FOUR, ai: true })
export const aiPutAside = shown({ ...FOUR, ai: true, press: ['.lv-do [data-kind="word"]'] })
