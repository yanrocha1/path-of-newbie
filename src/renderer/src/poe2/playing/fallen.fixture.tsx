// The Playing tab of an invented character: for how long, and after it died.
import type { LiveState } from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { Poe2Shell } from '../shell/Poe2Shell'
import { openFallen } from './fallen-offer'
import { tellDeath } from './fallen.fixture-data'
import { Full, pause, prepare, type Story } from './pretend-app.fixture-data'

const at = (story: Story, options: Parameters<typeof tellDeath>[0] & { open?: boolean }) => {
  const show = (): void => {
    prepare({ card: null, gameLevel: 30, ...story })
    tellDeath(options)
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show()
      await pause()
      await pause()
      if (options.open) {
        // As a press does, on a screen that is already there.
        openFallen()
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

export const offer = at({}, {})
export const offerEnglish = at({ language: 'en' }, {})
export const offerWithItem = at({ card: undefined }, {})
export const answer = at({}, { open: true })
export const answerEnglish = at({ language: 'en' }, { open: true })
export const answerWithItem = at({ card: undefined }, { open: true })
export const answerOfBuild = at({}, { open: true, dressed: false })

const alive = (playTime: LiveState['playTime']) => ({ more: { death: undefined, playTime } })
export const time = at({}, alive({ level: 38, since: '19:05', isOpen: true }))
export const timeEnglish = at(
  { language: 'en' },
  alive({ level: 145, since: '19:05', isOpen: true })
)
export const timeStopped = at({}, alive({ level: 38, since: '19:05', isOpen: false }))
/** Of the level the app only knows from now on. */
export const timeOfToday = at({}, alive({ level: null, since: '19:05', isOpen: true }))

const endgame = (maps: LiveState['maps']) => ({
  more: {
    death: undefined,
    playTime: { level: 145, since: '19:05', isOpen: true },
    maps
  }
})
const MAP = { level: 79, minutes: 6, deaths: 1 }
const LATE: Story = { gameLevel: 82 }
export const lastMap = at(LATE, endgame([MAP]))
export const lastMapEnglish = at({ ...LATE, language: 'en' }, endgame([{ ...MAP, deaths: 0 }]))
/** The longest it may be. */
export const lastMapUnknown = at(LATE, endgame([{ level: 79, minutes: 83, deaths: null }]))
/** All the lines there may be under the title, one over the other. */
const manyLines = (language: 'pt' | 'en') =>
  at(
    { gameLevel: 82, language },
    {
      more: {
        death: undefined,
        missing: 'middle',
        playTime: { level: null, since: '00:00', isOpen: true },
        maps: [{ level: 79, minutes: 0, deaths: 0 }]
      }
    }
  )
export const lines = manyLines('pt')
export const linesEnglish = manyLines('en')
