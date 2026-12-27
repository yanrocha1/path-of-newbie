// The invented file of the game's planner, in the whole app.
import { NO_PIECES, type OwnPieces } from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { Poe2Shell } from '../shell/Poe2Shell'
import { showPlanner } from './planner-file.fixture-data'
import { Full, pause, type Story } from './pretend-app.fixture-data'

/** Copied in the game by an invented person, for the places the file leaves empty. */
const WORN: OwnPieces = {
  ...NO_PIECES,
  worn: [
    { slot: 'Weapon 1', name: 'Doom Chant', base: null, kind: 'wand', rarity: 'rare' },
    { slot: 'Helmet', name: 'Grim Veil', base: null, kind: 'helmet', rarity: 'rare' },
    { slot: 'Ring 1', name: 'Sapphire Ring', base: null, kind: 'ring', rarity: 'magic' }
  ],
  canUndo: true
}

const planner = (story: Story, pieces: OwnPieces = NO_PIECES): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => showPlanner(story, pieces),
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      showPlanner(story, pieces)
      await pause()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })

export const build = planner({ tab: 'build' })
export const buildEnglish = planner({ tab: 'build', language: 'en' })
export const playing = planner({ tab: 'playing' })
export const tree = planner({ tab: 'tree' })
export const buildOwn = planner({ tab: 'build' }, WORN)
export const playingOwn = planner({ tab: 'playing' }, WORN)
