// What the person uses and what the build asks for, never mixed: an invented monk with two weapon sets.
import { NO_PIECES, type OwnPieces } from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { showGearOf, showWeaponSet } from '../build/gear-view'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { GEAR_LAYOUT, GearLayoutChoice, type GearLayout } from '../screens/gear-layout'
import { Poe2Shell } from '../shell/Poe2Shell'
import { showMonk, SIX_PIECES } from './own-and-goal.fixture-data'

type Shown = {
  readonly pieces?: OwnPieces
  readonly set?: 1 | 2
  readonly whose?: 'own' | 'goal'
  readonly focus?: string
  readonly layout?: GearLayout
}

const monk = (story: Story, shown: Shown = {}): ReturnType<typeof defineFixture> => {
  const { pieces = SIX_PIECES, set = 1, whose = pieces === NO_PIECES ? 'goal' : 'own' } = shown
  const show = (): void => {
    showMonk(story, pieces)
    showGearOf(whose)
    showWeaponSet(set)
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show()
      // The person's numbers wait a moment before they are asked.
      await pause()
      await pause()
      const place = document.querySelector<HTMLElement>(`.build [data-place="${shown.focus}"]`)
      place?.focus({ preventScroll: true })
      // Without the hint, which would cover the pieces being compared.
      place?.blur()
      await pause()
    },
    render: () => (
      <Full>
        <GearLayoutChoice.Provider value={shown.layout ?? GEAR_LAYOUT}>
          <Poe2Shell />
        </GearLayoutChoice.Provider>
      </Full>
    )
  })
}

export const playing = monk({ tab: 'playing' })
export const playingSecondSet = monk({ tab: 'playing' }, { set: 2 })
export const playingGoal = monk({ tab: 'playing' }, { whose: 'goal' })
export const playingNothing = monk({ tab: 'playing' }, { pieces: NO_PIECES })
export const playingEnglish = monk({ tab: 'playing', language: 'en' })
export const buildA = monk({ tab: 'build' }, { layout: 'A', focus: 'body' })
export const buildB = monk({ tab: 'build' }, { layout: 'B', focus: 'body' })
export const buildBGoal = monk(
  { tab: 'build' },
  { layout: 'B', whose: 'goal', set: 2, focus: 'weapon' }
)
export const buildANothing = monk({ tab: 'build' }, { layout: 'A', pieces: NO_PIECES })
export const buildBNothing = monk({ tab: 'build' }, { layout: 'B', pieces: NO_PIECES })
export const buildAEnglish = monk({ tab: 'build', language: 'en' }, { layout: 'A', focus: 'body' })
export const buildBEnglish = monk({ tab: 'build', language: 'en' }, { layout: 'B', focus: 'body' })
