// The points of each weapon set beside the pieces of each weapon set, late in the game, all invented.
import { LIVE_OFF, type LiveState } from '../../../../shared/poe2/live'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useBuild } from '../build/current-build'
import { showGearOf, showWeaponSet } from '../build/gear-view'
import { useLive } from '../playing/live-character'
import { showFullSet } from '../playing/full-set.fixture-data'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import { MONK } from './own-and-goal-builds.fixture-data'
import { showMonk, SIX_PIECES } from './own-and-goal.fixture-data'
import { useLive as useFollowed } from './live-store'

const both = (
  whose: 'own' | 'goal',
  language: Story['language'] = 'pt'
): ReturnType<typeof defineFixture> => {
  const story: Story = { tab: 'playing', language }
  const show = async (): Promise<void> => {
    await showFullSet(story, { 2: { open: 5, put: [], back: [] } })
    const { trees, activeTreeIndex } = useBuild.getState().build!.sets
    const { game } = useLive.getState()
    showMonk(story, SIX_PIECES, { ...MONK, sets: { ...MONK.sets, trees, activeTreeIndex } })
    const state: LiveState = { ...LIVE_OFF, on: true, className: 'invoker', character: game }
    const tree = (await import('../../../../../resources/poe2-trees/1_0.json'))
      .default as unknown as Poe2CompactTree
    pretendAlso({
      poe2Live: { get: async () => state },
      poe2Engine: { getTreeData: async () => tree }
    })
    useFollowed.setState({ state })
    useLive.setState({ game })
    showGearOf(whose)
    showWeaponSet(2)
  }
  return defineFixture({
    setup: () => void show(),
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      await show()
      await pause()
      await pause()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

export const own = both('own')
export const goal = both('goal')
export const english = both('own', 'en')
