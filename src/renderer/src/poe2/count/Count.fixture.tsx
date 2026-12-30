// The count of how many use the app: the notice, its place in the settings and in the first run.
import type { CountState } from '../../../../shared/poe2/count'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { en } from '../i18n/en'
import { pt } from '../i18n/pt'
import { Full, pause, prepare, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences, type Poe2Language } from '../preferences/preferences-store'
import { useSettingsPlace } from '../settings/settings-place'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useCount } from './count-store'

/** Main as it answers in the app of a person; `keeps` false is a disk that takes nothing. */
function pretendCount(first: Partial<CountState>, keeps: boolean): void {
  let state: CountState = { isHere: true, on: true, notice: false, ...first }
  const become = (next: Partial<CountState>): CountState => {
    state = { ...state, ...next }
    useCount.setState({ state })
    return state
  }
  pretendAlso({
    poe2Count: {
      get: async () => state,
      setOn: async (on) => {
        const next = become({ on: on && keeps, notice: false })
        if (!keeps) {
          throw new Error('full')
        }
        return next
      },
      shown: async () => void Object.assign(window, { countTold: 'shown' }),
      close: async () => {
        Object.assign(window, { countTold: 'closed' })
        become({ notice: false })
      }
    }
  })
  useCount.setState({ state, failed: null })
}

const page = (
  language: Poe2Language,
  story: Story,
  first: Partial<CountState> = {},
  then: { press?: string; keeps?: boolean; walk?: readonly string[] } = {}
): ReturnType<typeof defineFixture> => {
  const begin = (): void => {
    prepare({ card: null, level: 30, ...story, language })
    pretendCount(first, then.keeps ?? true)
    if (story.over === 'settings') {
      useSettingsPlace.setState({ page: 'data' })
    }
    if (story.over === 'first-use') {
      usePoe2Preferences.setState({ asksName: true, nickname: '' })
    }
  }
  return defineFixture({
    setup: begin,
    interact: async () => {
      await pause()
      begin()
      await pause()
      if (then.press) {
        document.querySelector<HTMLElement>(then.press)?.click()
        await pause()
      }
      for (const words of then.walk ?? []) {
        const buttons = [...document.querySelectorAll('button')]
        buttons.find(({ textContent }) => textContent?.startsWith(words))?.click()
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

const SWITCH = '#settings-count'

export const notice = page('pt', {}, { notice: true })
export const noticeEnglish = page('en', {}, { notice: true })
export const settings = page('pt', { over: 'settings' })
export const settingsEnglish = page('en', { over: 'settings' })
export const off = page('pt', { over: 'settings' }, {}, { press: SWITCH })
export const offEnglish = page('en', { over: 'settings' }, {}, { press: SWITCH })
export const notKept = page('pt', { over: 'settings' }, {}, { press: SWITCH, keeps: false })

const NOBODY: Story = { over: 'first-use', character: 'none', withoutAi: true }
export const noticeNotKept = page('pt', {}, { notice: true }, { walk: [pt.countOff], keeps: false })
export const firstRun = page(
  'pt',
  NOBODY,
  { notice: true },
  { walk: [pt.notNow, pt.skip, pt.readyGo] }
)
export const firstRunEnglish = page(
  'en',
  NOBODY,
  { notice: true },
  { walk: [en.notNow, en.skip, en.readyGo] }
)
