// Where the game's pictures show. The drawings here are made up: no picture of the game.
import type { Poe2Build, Poe2BuildItem } from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useBuild } from '../build/current-build'
import { showPlanner } from '../playing/planner-file.fixture-data'
import { PRETEND_BUILD } from '../playing/pretend-build.fixture-data'
import { Full, pause, prepare, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { madeUp } from './made-up-picture.fixture-data'
import { picturesAre } from './picture-door'

/** Pieces that have no picture in the app, instead of the ones that do. */
const OTHERS: Readonly<Record<string, Partial<Poe2BuildItem>>> = {
  'Attuned Wand': { base: 'Bone Wand' },
  'Oracular Focus': { base: 'Twig Focus', name: 'Twig Focus' },
  'Magus Tiara': { base: 'Felt Cap', name: 'Goldrim', rarity: 'UNIQUE' },
  'Altar Robe': { base: 'Tattered Robe' },
  'Adorned Gloves': { base: 'Stitched Gloves', name: 'Hale Stitched Gloves of the Fox' },
  'Elaborate Sandals': { base: 'Straw Sandals' },
  'Fine Belt': { base: 'Rawhide Belt' },
  'Solar Amulet': { base: 'Bloodstone Amulet' },
  'Sapphire Ring': { base: 'Ruby Ring' }
}
const BUILD = JSON.parse(JSON.stringify(PRETEND_BUILD), (_key, value) =>
  value && typeof value === 'object' && typeof value.base === 'string'
    ? { ...value, ...OTHERS[value.base] }
    : value
) as Poe2Build

function showPieces(now: Story): void {
  prepare(now)
  pretendAlso({ poe2Build: { getCurrent: async () => BUILD } })
  const told = summariseBuild(BUILD)
  usePoe2Preferences.setState({ build: told.key })
  useBuild.setState({ build: BUILD, told, selection: savedSelection(BUILD), loaded: true })
}

const story = (
  now: Story,
  pictures: 'coming' | 'here' | 'off',
  showBuild: (now: Story) => void = showPieces
): ReturnType<typeof defineFixture> => {
  const show = (): void => {
    showBuild(now)
    pretendAlso({
      poe2Pictures: {
        isOn: async () => pictures !== 'off',
        get: (key) => (pictures === 'coming' ? new Promise(() => {}) : Promise.resolve(madeUp(key)))
      }
    })
  }
  return defineFixture({
    setup: () => {
      show()
      picturesAre(pictures !== 'off')
    },
    interact: async () => {
      await pause()
      show()
      await pause()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

export const buildSymbols = story({ tab: 'build' }, 'coming')
export const buildPictures = story({ tab: 'build' }, 'here')
export const buildOff = story({ tab: 'build' }, 'off')
export const gemsSymbols = story({ tab: 'build' }, 'coming', showPlanner)
export const gemsPictures = story({ tab: 'build' }, 'here', showPlanner)
export const gemsOff = story({ tab: 'build' }, 'off', showPlanner)
export const playingSymbols = story({ tab: 'playing' }, 'coming')
export const playingPictures = story({ tab: 'playing' }, 'here')
export const settingsOn = story({ over: 'settings' }, 'here')
export const settingsOff = story({ over: 'settings' }, 'off')
