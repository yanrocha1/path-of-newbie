// The search for prices and the count of who uses the app: told in the first run, once to who already used it,
// and in the settings.
import type { CopiedItemState } from '../../../../shared/poe2/copied-item'
import type { CountState } from '../../../../shared/poe2/count'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { en } from '../i18n/en'
import { pt } from '../i18n/pt'
import { Full, pause, prepare, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences, type Poe2Language } from '../preferences/preferences-store'
import { useSettingsPlace } from '../settings/settings-place'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useCount } from '../count/count-store'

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

function pretendPrices(first: Partial<CopiedItemState>, keeps: boolean): void {
  let state: CopiedItemState = { on: true, broken: false, card: null, asksSite: true, ...first }
  const become = (next: Partial<CopiedItemState>): CopiedItemState =>
    (state = { ...state, ...next })
  pretendAlso({
    poe2CopiedItem: {
      get: async () => state,
      setAsksSite: async (on) => {
        become({ asksSite: on && keeps })
        if (!keeps) {
          throw new Error('full')
        }
        return state
      },
      siteTold: async (told) => {
        Object.assign(window, { siteTold: told })
        return become(told === 'closed' ? { siteUntold: undefined } : {})
      }
    }
  })
  useCopiedItem.setState({ state })
}

const page = (
  language: Poe2Language,
  story: Story,
  first: Partial<CountState> = {},
  then: {
    press?: string
    keeps?: boolean
    walk?: readonly string[]
    page?: 'general' | 'data'
    prices?: Partial<CopiedItemState>
  } = {}
): ReturnType<typeof defineFixture> => {
  const begin = (): void => {
    prepare({ card: null, level: 30, ...story, language })
    pretendCount(first, then.keeps ?? true)
    pretendPrices({ siteUntold: first.notice || undefined, ...then.prices }, then.keeps ?? true)
    if (story.over === 'settings') {
      useSettingsPlace.setState({ page: then.page ?? 'data' })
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
      for (const words of then.walk ?? []) {
        const buttons = [...document.querySelectorAll('button')]
        buttons.find(({ textContent }) => textContent?.startsWith(words))?.click()
        await pause()
      }
      if (then.press) {
        document.querySelectorAll<HTMLElement>(then.press).forEach((one) => one.click())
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

const COUNT = '#settings-count'
const PRICES = '#settings-asks-site'
const OFF = '.told .told-acts > button:first-child, .told .po-setting-end > button'
const NEW = { notice: true }
const GENERAL = { page: 'general' } as const

export const settings = page('pt', { over: 'settings' })
export const settingsEnglish = page('en', { over: 'settings' })
export const off = page('pt', { over: 'settings' }, {}, { press: COUNT })
export const notKept = page('pt', { over: 'settings' }, {}, { press: COUNT, keeps: false })
export const prices = page('pt', { over: 'settings' }, {}, GENERAL)
export const pricesOff = page('pt', { over: 'settings' }, {}, { ...GENERAL, press: PRICES })
export const pricesNotKept = page(
  'pt',
  { over: 'settings' },
  {},
  { ...GENERAL, press: PRICES, keeps: false }
)
export const pricesNotKeptEnglish = page(
  'en',
  { over: 'settings' },
  {},
  { ...GENERAL, press: PRICES, keeps: false }
)
export const pricesOffEnglish = page('en', { over: 'settings' }, {}, { ...GENERAL, press: PRICES })

/** Who already used the app, once. */
export const again = page('pt', {}, NEW)
export const againEnglish = page('en', {}, NEW)
export const againOff = page('pt', {}, NEW, { press: OFF })
export const againNotKept = page('pt', {}, NEW, { press: OFF, keeps: false })
export const againWasOff = page('pt', {}, NEW, { prices: { asksSite: false } })
export const pricesAlone = page('pt', {}, { ...NEW, isHere: false })

const NOBODY: Story = { over: 'first-use', character: 'none', withoutAi: true }
const walk = [pt.notNow, pt.skip]
export const firstRun = page('pt', NOBODY, NEW, { walk })
export const firstRunEnglish = page('en', NOBODY, NEW, { walk: [en.notNow, en.skip] })
export const firstRunOff = page('pt', NOBODY, NEW, { walk, press: OFF })
export const firstRunOffEnglish = page('en', NOBODY, NEW, {
  walk: [en.notNow, en.skip],
  press: OFF
})
export const firstRunReady = page('pt', NOBODY, NEW, { walk: [...walk, pt.next, pt.readyGo] })
