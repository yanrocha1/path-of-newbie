// What the person uses and what the build asks for, never mixed: an invented monk with two weapon sets.
import type { Poe2Build } from '../../../../shared/poe2/build'
import { NO_PIECES, type OwnPieces } from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { showGearOf, showWeaponSet } from '../build/gear-view'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import {
  MACE_AND_SHIELD_ASKED,
  MONK_IN_PHASES,
  MONK_PLANNED
} from './own-and-goal-builds.fixture-data'
import {
  MACE_AND_SHIELD,
  MACE_AND_SHIELD_MOVED,
  showMonk,
  SIX_PIECES,
  STAFF_DISPLACED,
  STAFF_IN_FIRST,
  STAFF_IN_SECOND
} from './own-and-goal.fixture-data'

type Shown = {
  readonly pieces?: OwnPieces
  /** What is kept after the app itself moved one. */
  readonly later?: OwnPieces
  readonly build?: Poe2Build
  readonly onlyFirst?: boolean
  readonly set?: 1 | 2
  readonly whose?: 'own' | 'goal'
  readonly focus?: string
  /** The person's attributes, open to be corrected. */
  readonly attributes?: true
}

const monk = (story: Story, shown: Shown = {}): ReturnType<typeof defineFixture> => {
  const { pieces = SIX_PIECES, set = 1, whose = pieces === NO_PIECES ? 'goal' : 'own' } = shown
  const show = (kept: OwnPieces): void => {
    showMonk(story, kept, shown.build, shown.onlyFirst)
    showGearOf(whose)
    showWeaponSet(set)
  }
  return defineFixture({
    setup: () => show(pieces),
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show(shown.later ?? pieces)
      // The person's numbers wait a moment before they are asked.
      await pause()
      await pause()
      const place = document.querySelector<HTMLElement>(`.build [data-place="${shown.focus}"]`)
      place?.focus({ preventScroll: true })
      // Without the hint, which would cover the pieces being compared.
      place?.blur()
      await pause()
      if (shown.attributes) {
        const line = document.querySelector<HTMLElement>('.own-attributes button')!
        line.click()
        await pause()
        line.scrollIntoView({ block: 'center' })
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

export const playing = monk({ tab: 'playing' })
export const playingSecondSet = monk({ tab: 'playing' }, { set: 2 })
export const playingGoal = monk({ tab: 'playing' }, { whose: 'goal' })
export const playingNothing = monk({ tab: 'playing' }, { pieces: NO_PIECES })
export const playingEnglish = monk({ tab: 'playing', language: 'en' })
export const playingGoalEnglish = monk({ tab: 'playing', language: 'en' }, { whose: 'goal' })
export const build = monk({ tab: 'build' }, { focus: 'body' })
export const buildAttributes = monk({ tab: 'build' }, { focus: 'body', attributes: true })
export const buildGoal = monk({ tab: 'build' }, { whose: 'goal', focus: 'body' })
export const buildGoalSecondSet = monk({ tab: 'build' }, { whose: 'goal', set: 2, focus: 'weapon' })
export const buildNothing = monk({ tab: 'build' }, { pieces: NO_PIECES })
export const buildEnglish = monk({ tab: 'build', language: 'en' }, { focus: 'body' })
export const buildGoalEnglish = monk(
  { tab: 'build', language: 'en' },
  { whose: 'goal', focus: 'body' }
)
// Pieces kept by an older version: the staff where the dagger goes, or taken off by it.
export const weaponMoved = monk(
  { tab: 'build' },
  { pieces: STAFF_IN_FIRST, later: STAFF_IN_SECOND, set: 2 }
)
export const weaponAsked = monk({ tab: 'build' }, { pieces: STAFF_DISPLACED, set: 2 })
export const weaponAskedEnglish = monk(
  { tab: 'build', language: 'en' },
  { pieces: STAFF_DISPLACED, set: 2 }
)
export const weaponsMoved = monk(
  { tab: 'build' },
  { pieces: MACE_AND_SHIELD, later: MACE_AND_SHIELD_MOVED, build: MACE_AND_SHIELD_ASKED, set: 2 }
)

export const buildPhases = monk({ tab: 'build' }, { build: MONK_IN_PHASES, focus: 'body' })
export const buildPhasesNothing = monk(
  { tab: 'build', language: 'en' },
  { build: MONK_IN_PHASES, pieces: NO_PIECES }
)
export const planned = monk(
  { tab: 'build' },
  { build: MONK_PLANNED, whose: 'goal', focus: 'weapon' }
)
export const plannedOwn = monk({ tab: 'build' }, { build: MONK_PLANNED, focus: 'boots' })
export const plannedEnglish = monk(
  { tab: 'build', language: 'en' },
  { build: MONK_PLANNED, whose: 'goal', focus: 'gloves' }
)
export const plannedPlaying = monk({ tab: 'playing' }, { build: MONK_PLANNED, whose: 'goal' })
const FIRST_ONLY: Shown = { set: 2, onlyFirst: true }
export const buildFirstOnly = monk({ tab: 'build' }, FIRST_ONLY)
export const buildGoalFirstOnly = monk({ tab: 'build' }, { ...FIRST_ONLY, whose: 'goal' })
export const buildFirstOnlyEnglish = monk({ tab: 'build', language: 'en' }, FIRST_ONLY)
export const playingFirstOnly = monk({ tab: 'playing' }, FIRST_ONLY)
export const playingGoalFirstOnly = monk({ tab: 'playing' }, { ...FIRST_ONLY, whose: 'goal' })
