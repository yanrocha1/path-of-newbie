// The title of Playing: a point to spend, or the next step of the act with where it is.
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { GemWarnings, LevelingPlan, LevelingStep } from '../../../../shared/poe2/leveling'
import { useLeveling } from '../leveling/leveling-store'
import { pretendLeveling, type PretendLeveling } from '../leveling/pretend-leveling.fixture-data'
import { updatePreferences, type Poe2Language } from '../preferences/preferences-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { Full, pause, prepare } from './pretend-app.fixture-data'
import { Fed, QUIET } from './pretend-window.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'

type Told = PretendLeveling & {
  /** Pressed once everything shows. */
  press?: string
  isSecond?: boolean
  language?: Poe2Language
  spoilers?: boolean
  /** Said of the next step, which is then a gem that lacks something. */
  warned?: GemWarnings
  /** The next step is two weapons that change place. */
  isSwap?: boolean
  /** The next step is a piece the author only described, with a point that may be there. */
  isUncertain?: boolean
}

type OwnStep = Partial<LevelingStep> & Pick<LevelingStep, 'id' | 'kind'>
const lacking = (warned: GemWarnings): OwnStep => ({
  ...warned,
  id: 'gem/explosive-shot',
  kind: 'gem',
  gem: 'Explosive Shot',
  instead: null
})
const SWAP: OwnStep = {
  id: 'piece/weapon/swap-glass-shank',
  kind: 'piece',
  slot: 'weapon',
  unique: null,
  base: 'Glass Shank',
  lookFor: [],
  weaponSet: 1,
  swaps: { unique: null, base: 'Crude Bow' }
}

const DESCRIBED: OwnStep = {
  id: 'piece/helmet/any',
  kind: 'piece',
  slot: 'helmet',
  unique: null,
  base: null,
  lookFor: [],
  said: 'Capacete com vida e Spirit, de preferência com resistência a dano de frio e de caos até o Ato 5'
}
const withSpare = (plan: LevelingPlan): LevelingPlan => {
  const points = plan.acts.flatMap(({ steps }) => steps).filter(({ kind }) => kind === 'points')
  const spare = points.find(({ state }) => state === 'later')?.id
  const one = (step: LevelingStep): LevelingStep =>
    step.kind === 'points' && step.id === spare ? { ...step, take: 1, isMaybe: true } : step
  return spare
    ? { ...plan, spare, acts: plan.acts.map((act) => ({ ...act, steps: act.steps.map(one) })) }
    : plan
}

/** The same plan with another step as its next one. */
function withNext(plan: LevelingPlan, own: OwnStep): LevelingPlan {
  const acts = plan.acts.map((one) => ({
    ...one,
    steps: one.steps.map((step): LevelingStep => {
      const { act, state, level } = step
      return step.id === plan.next
        ? ({ act, state, level, from: 'guide', why: null, ...own } as LevelingStep)
        : step
    })
  }))
  return { ...plan, acts, next: own.id }
}

function at(told: Told): ReturnType<typeof defineFixture> {
  const own = pretendLeveling({ act: 3, ...told })
  const next = told.warned
    ? lacking(told.warned)
    : told.isSwap
      ? SWAP
      : told.isUncertain
        ? DESCRIBED
        : null
  const get = async (): Promise<LevelingPlan | null> => {
    const plan = await own.get()
    // With no level in the plan the screen never says there is no point to spend.
    const known = plan && { ...plan, level: 36 }
    const shown = known && next ? withNext(known, next) : known
    return shown && told.isUncertain ? withSpare(shown) : shown
  }
  const api = { ...own, get }
  const show = (): void => {
    prepare({ card: null, gameLevel: 36, language: told.language })
    updatePreferences({ spoilers: told.spoilers ?? false })
    pretendAlso({ poe2Leveling: api })
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show()
      useLeveling.setState({ plan: await api.get(), isRead: true })
      await pause()
      await pause()
      if (told.press) {
        document.querySelector<HTMLElement>(told.press)?.click()
        await pause()
      }
    },
    render: () => (
      <Full>{told.isSecond ? <Fed view="second" chat={QUIET} card={null} /> : <Poe2Shell />}</Full>
    )
  })
}

export const roadPoint = at({ done: 5, points: 24 })
export const roadStep = at({ done: 5 })
export const roadGem = at({ act: 2, done: 5 })
export const roadPiece = at({ act: 2, done: 6 })
export const roadStepSpoilers = at({ done: 5, spoilers: true })
export const roadStepEnglish = at({ done: 5, language: 'en' })
export const roadShown = at({ done: 5, press: '.lv-reveal' })
export const roadAct1 = at({ act: 1, done: 0 })
export const secondStep = at({ done: 5, isSecond: true })
export const secondShown = at({ done: 5, isSecond: true, press: '.lv-reveal' })
export const secondSpoilers = at({ done: 5, isSecond: true, spoilers: true })
export const secondPoint = at({ done: 5, points: 24, isSecond: true })
export const roadCrowded = at({ done: 5, crowded: true })
export const roadCrowdedPiece = at({ done: 6, crowded: true })
export const roadPieceEnglish = at({ act: 2, done: 6, language: 'en' })
export const secondCrowded = at({ done: 6, crowded: true, isSecond: true })
const LACKS: Told = {
  done: 5,
  warned: {
    needs: { weapons: ['Crossbow'], from: 45, weaponSet: 2 },
    spirit: { asks: 90, has: 60, ofPieces: true }
  }
}
export const roadWarned = at(LACKS)
export const roadWarnedEnglish = at({ ...LACKS, language: 'en' })
/** The guide says a piece gives Spirit, and not how much. */
const OPEN: Told = {
  ...LACKS,
  warned: { ...LACKS.warned, spirit: { asks: 90, has: 60, ofPieces: false, isOpen: true } }
}
export const roadOpenSpirit = at(OPEN)
export const roadOpenSpiritEnglish = at({ ...OPEN, language: 'en' })
export const roadSwap = at({ done: 5, isSwap: true })
export const roadSwapEnglish = at({ done: 5, isSwap: true, language: 'en' })
export const roadUncertain = at({ done: 5, isUncertain: true })
export const roadUncertainEnglish = at({ done: 5, isUncertain: true, language: 'en' })
export const secondUncertain = at({ done: 5, isUncertain: true, isSecond: true })
export const roadAsks = at({ done: 5, asks: true })
export const roadAsksEnglish = at({ done: 5, asks: true, language: 'en' })
export const roadAsksPoint = at({ done: 5, points: 24, asks: true })
export const roadAsksPointEnglish = at({ done: 5, points: 24, asks: true, language: 'en' })
export const secondWarned = at({ ...LACKS, isSecond: true })
