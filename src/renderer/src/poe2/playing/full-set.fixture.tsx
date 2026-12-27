// A set of weapons that does not go on before some points are given back, in the whole app.
import type { SaidRooms } from '../../../../shared/poe2/live/said-rooms'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { Poe2Shell } from '../shell/Poe2Shell'
import { showFullSet } from './full-set.fixture-data'
import { Full, pause, type Story } from './pretend-app.fixture-data'

const FIVE: SaidRooms = { 2: { open: 5, put: [], back: [] } }

const press = async (text: string, index = 0): Promise<void> => {
  const all = [...document.querySelectorAll<HTMLElement>('.pl-panel button')]
  all.filter((one) => one.textContent?.includes(text))[index]?.click()
  await pause()
  await pause()
}

const full = (
  story: Story = {},
  { rooms, after }: { rooms?: SaidRooms; after?: () => Promise<void> } = {}
): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => void showFullSet(story, rooms),
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      await showFullSet(story, rooms)
      await pause()
      await after?.()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })

export const stopped = full()
export const stoppedEnglish = full({ language: 'en' })
/** The points to give back, in their order, in the place of the next ones. */
export const giveBack = full({}, { after: () => press('Ver quais') })
export const correcting = full({}, { after: () => press('Conjunto 2') })
/** The game shows five where the app supposed seven. */
export const corrected = full({}, { rooms: FIVE })
export const correctedOpen = full({}, { rooms: FIVE, after: () => press('Conjunto 2') })
export const giveBackUnknown = full({}, { rooms: FIVE, after: () => press('Ver quais', 1) })
export const correctedEnglish = full({ language: 'en' }, { rooms: FIVE })
