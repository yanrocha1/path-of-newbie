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
}

/** The same plan with a gem that lacks something as its next step. */
function withWarned(plan: LevelingPlan, warned: GemWarnings): LevelingPlan {
  const acts = plan.acts.map((one) => ({
    ...one,
    steps: one.steps.map((step): LevelingStep => {
      const { id, act, state, level } = step
      return id === plan.next
        ? {
            id,
            act,
            state,
            level,
            ...warned,
            from: 'guide',
            why: null,
            kind: 'gem',
            gem: 'Explosive Shot',
            instead: null
          }
        : step
    })
  }))
  return { ...plan, acts }
}

function at(told: Told): ReturnType<typeof defineFixture> {
  const own = pretendLeveling({ act: 3, ...told })
  const { warned } = told
  const get = async (): Promise<LevelingPlan | null> => {
    const plan = await own.get()
    // With no level in the plan the screen never says there is no point to spend.
    const known = plan && { ...plan, level: 36 }
    return known && warned ? withWarned(known, warned) : known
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
export const secondWarned = at({ ...LACKS, isSecond: true })
