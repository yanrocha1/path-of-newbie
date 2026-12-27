// The Playing tab when more than one thing has something to tell: only one of them does.
import type { LiveState } from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useAheadStore } from '../live/ahead-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { openFallen } from './fallen-offer'
import { tellDeath } from './fallen.fixture-data'
import { ONE_LEVEL } from './level-news.fixture-data'
import { LACK, whereFor } from './look-ahead.fixture-data'
import { Full, pause, prepare, type Story } from './pretend-app.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'

type Told = {
  death?: boolean
  level?: boolean
  opens?: 'help' | 'where'
  dressed?: boolean
}

const at = (story: Story, { death = false, level = false, opens, dressed }: Told) => {
  const show = (): void => {
    prepare({ card: null, gameLevel: 30, ...story })
    const more: Partial<LiveState> = {
      ...(!death && { death: undefined }),
      ...(level && { levelNews: { ...ONE_LEVEL, level: 30, after: 29, of: 'invented' } })
    }
    tellDeath({ more, dressed })
    pretendAlso({
      poe2Live: {
        ahead: async () => ({ next: LACK, spirit: null }),
        whereToGet: async () => whereFor(LACK)
      }
    })
  }
  return defineFixture({
    setup: () => {
      useAheadStore.setState({ of: null, ahead: null, where: null })
      show()
    },
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show()
      await pause()
      // What comes next is measured a moment after the last change.
      await pause()
      await pause()
      if (opens === 'help') {
        openFallen()
      } else if (opens === 'where') {
        document.querySelector<HTMLElement>('.pl-ahead')?.click()
      }
      await pause()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

const ALL: Told = { death: true, level: true }
export const all = at({}, ALL)
export const allEnglish = at({ language: 'en' }, ALL)
export const allWithItem = at({ card: undefined }, ALL)
export const help = at({}, { ...ALL, opens: 'help' })
export const helpEnglish = at({ language: 'en' }, { ...ALL, opens: 'help' })
export const helpOfBuild = at({}, { ...ALL, opens: 'help', dressed: false })
export const helpWithItem = at({ card: undefined }, { ...ALL, opens: 'help' })
export const level = at({}, { level: true })
export const levelEnglish = at({ language: 'en' }, { level: true })
export const ahead = at({}, {})
export const aheadEnglish = at({ language: 'en' }, {})
export const where = at({}, { opens: 'where' })
export const whereEnglish = at({ language: 'en' }, { opens: 'where' })
export const withoutBuild = at({ character: 'none' }, ALL)
export const withoutPieces = at({}, { ...ALL, dressed: false })
