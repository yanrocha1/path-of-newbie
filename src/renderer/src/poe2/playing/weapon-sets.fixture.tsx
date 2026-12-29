// A build that uses other points with each set of weapons, in the whole app.
import { defineFixture } from '../../component-fixtures/component-fixture'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useLive } from './live-character'
import { Full, pause, type Story } from './pretend-app.fixture-data'
import { Fed, QUIET } from './pretend-window.fixture-data'
import { useLeveling } from '../leveling/leveling-store'
import { pretendLeveling } from '../leveling/pretend-leveling.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'
import { showSets } from './weapon-sets.fixture-data'

const sets = (story: Story, view?: 'second' | 'mini'): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => void showSets(story),
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      await showSets(story)
      await pause()
    },
    render: () => <Full>{view ? <Fed view={view} chat={QUIET} card={null} /> : <Poe2Shell />}</Full>
  })

export const tree = sets({ tab: 'tree' })
export const treeEnglish = sets({ tab: 'tree', language: 'en' })
/** With the next point in the first set. */
export const treePair = sets({ tab: 'tree', level: 43 })
export const playing = sets({ tab: 'playing' })
export const playingEnglish = sets({ tab: 'playing', language: 'en' })
export const playingTalking = sets({ tab: 'playing', chatting: true })
/** With one more common point, the next one pays for one in each set. */
export const playingPair = sets({ tab: 'playing', level: 43 })
export const second = sets({ level: 43 }, 'second')
export const mini = sets({ level: 43 }, 'mini')

/** No point to spend: the campaign has the title, and the next point waits in the tree. */
const plan = pretendLeveling({ act: 3, done: 5 })
const showResting = async (): Promise<void> => {
  await showSets({ tab: 'playing', level: 43, gameLevel: 43 })
  const taken = Object.values(useLive.getState().byHand)[0]?.taken ?? null
  const at = '2026-01-01T00:00:00Z'
  useLive.setState({ game: { level: 43, taken, source: 'game-log', at } })
  pretendAlso({ poe2Leveling: plan })
  const told = await plan.get()
  useLeveling.setState({ plan: told && { ...told, level: 43 }, isRead: true })
}
export const playingResting = defineFixture({
  setup: () => void showResting(),
  interact: async () => {
    await pause()
    await showResting()
    await pause()
  },
  render: () => (
    <Full>
      <Poe2Shell />
    </Full>
  )
})
