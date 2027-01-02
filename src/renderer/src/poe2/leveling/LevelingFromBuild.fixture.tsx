// The Leveling tab as the app makes it alone, from invented files of one, four, five and seven phases.
import type { defineFixture } from '../../component-fixtures/component-fixture'
import {
  makePlan,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  withAllTaken,
  withoutAllTaken,
  type LevelingMarks,
  withWritten,
  type BuildActs,
  type LevelingEdits,
  type LevelingPlan,
  type LevelingStep,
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
  seven: { className: 'Warrior', ascendancy: 'Titan' },
  five: { className: 'Monk', ascendancy: 'Acolyte of Chayula' }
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
  /** The next step is a piece the author only described, with a point nobody knows of beside it. */
  isUncertain?: boolean
}

function uncertain(plan: LevelingPlan): LevelingPlan {
  const all = plan.acts.flatMap(({ steps }) => steps)
  const piece = all.find(({ kind, state }) => kind === 'piece' && state === 'later')
  const point = all.find(({ kind, state }) => kind === 'points' && state === 'later')
  const said =
    'Capacete com vida e Spirit, de preferência com resistência a dano de frio e de caos até o Ato 5'
  return {
    ...plan,
    next: piece?.id ?? null,
    ...(point && { spare: point.id }),
    acts: plan.acts.map((act) => ({
      ...act,
      steps: act.steps.map((step): LevelingStep => {
        if (step.id === piece?.id && step.kind === 'piece') {
          return { ...step, state: 'now', slot: 'helmet', unique: null, base: null, said }
        }
        if (step.id === point?.id && step.kind === 'points') {
          return { ...step, take: 1, isMaybe: true }
        }
        return step.state === 'now' ? { ...step, state: 'later' } : step
      })
    }))
  }
}

function apiOf({ build, level, done = [], ai = false, isUncertain }: Story): Poe2LevelingApi {
  let marks: LevelingMarks = {
    ...NO_MARKS,
    steps: Object.fromEntries(done.map((id) => [id, true]))
  }
  let isOwn = false
  const { guide, begins } = made[build]
  const get: Poe2LevelingApi['get'] = async () => {
    const plan = makePlan({
      build,
      path: '',
      guide: guide as unknown as BuildActs,
      begins,
      edits: ai ? (isOwn ? withWritten(BY_AI, { acts: {}, choices: {} }, true) : BY_AI) : NO_EDITS,
      marks,
      person: { ...NOBODY, level },
      said: null
    })
    return isUncertain ? uncertain(plan) : plan
  }
  return {
    get,
    mark: async (step, isDone) => {
      marks = { ...marks, steps: { ...marks.steps, [step]: isDone } }
      return true
    },
    choose: async (step, option) => {
      const options = option === null ? {} : { ...marks.options, [step]: option }
      marks = { ...marks, options, steps: { ...marks.steps, [step]: true } }
      return true
    },
    tookAll: async (all) => {
      marks = all === null ? withoutAllTaken(marks) : withAllTaken(marks, level ?? 1, all)
      return true
    },
    useOwn: async (own) => {
      isOwn = own
      return true
    },
    readCampaign: async () => ({ answer: null, whose: '', isNew: false }),
    sayCampaign: async () => true,
    matchGame: async () => false,
    tookRest: async () => false,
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

/** The game told nothing of the bonuses, and the app asks once. */
const ASKS: Story = { build: 'four', level: 27 }
export const asksOfAll = shown(ASKS)
export const asksOfAllEnglish = shown({ ...ASKS, language: 'en' })
export const asksOfAllList = shown({ ...ASKS, view: 'list' })
export const asksOfAllListEnglish = shown({ ...ASKS, view: 'list', language: 'en' })
const YES = '.lv-ask button'
export const saidAll = shown({ ...ASKS, press: [YES] })
export const saidAllEnglish = shown({ ...ASKS, press: [YES], language: 'en' })
export const saidAllList = shown({ ...ASKS, press: [YES], view: 'list' })
export const saidAllTakenBack = shown({ ...ASKS, press: [YES, YES] })
export const uncertainRoad = shown({ ...ASKS, isUncertain: true })
export const uncertainRoadEnglish = shown({ ...ASKS, isUncertain: true, language: 'en' })
export const uncertainList = shown({ ...ASKS, isUncertain: true, view: 'list' })
export const saidNotAll = shown({
  ...ASKS,
  press: ['.lv-ask [data-kind="word"]', '.lv-left > button']
})
export const saidNotAllEnglish = shown({
  ...ASKS,
  language: 'en',
  press: ['.lv-ask [data-kind="word"]', '.lv-left > button']
})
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

/** A guide with a second set of weapons, a gem of the ascendancy and more auras than Spirit. */
const FIVE: Story = { build: 'five', level: 41, done: bonuses(ACT_1, ACT_2, ACT_3) }
const ofFive = (step: string): Story => ({ ...FIVE, press: [`[data-step="${step}"]`] })
export const setsOfWeapons = shown(ofFive('points/3'))
export const setsOfWeaponsEnglish = shown({ ...ofFive('points/3'), language: 'en' })
export const gemBeforeWeapon = shown(ofFive('gem/explosive-shot'))
export const gemBeforeWeaponEnglish = shown({ ...ofFive('gem/explosive-shot'), language: 'en' })
export const tooMuchSpirit = shown(ofFive('gem/wind-dancer'))
export const tooMuchSpiritEnglish = shown({ ...ofFive('gem/wind-dancer'), language: 'en' })
/** With all before them done, the gems of the phase are the ones on the screen. */
const PHASE_BEGAN: Story = {
  ...FIVE,
  view: 'list',
  done: [...FIVE.done!, 'points/2@3', 'points/3', 'flask/gargantuan']
}
export const warnedGemsList = shown(PHASE_BEGAN)
export const warnedGemsListEnglish = shown({ ...PHASE_BEGAN, language: 'en' })
export const setsOfWeaponsList = shown({ ...FIVE, view: 'list' })
export const setsOfWeaponsListEnglish = shown({ ...FIVE, view: 'list', language: 'en' })
const SECOND: Story = { ...FIVE, level: 45, press: ['[data-step="piece/weapon/bombard-crossbow"]'] }
export const secondWeapon = shown(SECOND)
export const secondWeaponEnglish = shown({ ...SECOND, language: 'en' })
const GIVEN: Story = {
  build: 'five',
  level: 22,
  done: bonuses(ACT_1, ACT_2),
  press: ['[data-step="gem/into-the-breach"]']
}
export const gemOfAscendancy = shown(GIVEN)
export const gemOfAscendancyEnglish = shown({ ...GIVEN, language: 'en' })
