// A set of weapons that does not go on before some points are given back, in the whole app.
import type { SaidRooms } from '../../../../shared/poe2/live/said-rooms'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { Poe2Shell } from '../shell/Poe2Shell'
import { showFullSet } from './full-set.fixture-data'
import { Full, pause, type Story } from './pretend-app.fixture-data'

const FIVE: SaidRooms = { 2: { open: 5, put: [], back: [] } }
const THREE: SaidRooms = { 2: { open: 3, put: [], back: [] } }

const press = async (text: string, index = 0): Promise<void> => {
  const all = [...document.querySelectorAll<HTMLElement>('.pl-panel button')]
  all.filter((one) => one.textContent?.includes(text))[index]?.click()
  await pause()
  await pause()
}

const full = (
  story: Story = {},
  { rooms, after, level }: { rooms?: SaidRooms; level?: number; after?: () => Promise<void> } = {}
): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => void showFullSet(story, rooms, level),
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      await showFullSet(story, rooms, level)
      await pause()
      await after?.()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })

/** Nothing but the build says the second set has points in the way: the number is asked first. */
export const stopped = full()
export const stoppedEnglish = full({ language: 'en' })
export const correcting = full({}, { after: () => press('Informar') })
/** The game shows five, as the app supposed: two have to come out. */
export const corrected = full({}, { rooms: FIVE })
export const correctedEnglish = full({ language: 'en' }, { rooms: FIVE })
export const correctedOpen = full({}, { rooms: FIVE, after: () => press('Conjunto 2') })
/** The points to give back, in their order, in the place of the next ones. */
export const giveBack = full({}, { rooms: FIVE, after: () => press('Ver quais') })
/** More points than the level gives: the app asks for both numbers, and says no other. */
export const lost = full({}, { level: 80 })
export const lostEnglish = full({ language: 'en' }, { level: 80 })
export const lostAsking = full({}, { level: 80, after: () => press('Conjunto 1') })
export const lostHalf = full({}, { level: 80, rooms: FIVE })
/** The game shows three: two more are in it than the app can tell. */
export const unknown = full({}, { rooms: THREE })
export const giveBackUnknown = full({}, { rooms: THREE, after: () => press('Ver quais') })
