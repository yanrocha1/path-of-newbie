// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { closeBring } from '../bring/bring-store'
import { textsIn } from '../i18n/texts'
import {
  loadPreferences,
  parsePreferences,
  resetPreferences,
  updatePreferences,
  usePoe2Preferences
} from '../preferences/preferences-store'
import { useSettingsPlace } from '../settings/settings-place'
import { SetupWizard } from '../setup/SetupWizard'
import { firstScreenIsUp } from '../shell/after-first-screen'
import { DialogProvider } from '../shell/dialog'
import { pretendThings } from './pretend-things.test-support'
import { openReadyScreen, useReadyScreen } from './ready-screen'
import { ReadyOffer } from './ReadyOffer'
import { ReadyScreen } from './ReadyScreen'

const answering = vi.hoisted(() => ({ now: false }))
vi.mock('../windows/shown-chat', () => ({ useIsAnswering: () => answering.now }))
vi.mock('../ai/use-program-download', () => ({
  useProgramDownload: () => ({ start: vi.fn(), cancel: vi.fn(), download: { kind: 'idle' } })
}))
vi.mock('../chat/use-account', () => ({
  useOnline: () => true,
  useNoticedProgress: () => {},
  useAccount: () => ({ notice: 'none', installed: true, signedIn: true, cancel: vi.fn() })
}))
vi.mock('../live/LiveConsent', () => ({ useLiveConsent: () => () => {} }))
vi.mock('../setup/LanguageStep', () => ({ LanguageStep: () => null }))
vi.mock('../bring/BringTalk', () => ({ BringTalk: () => null }))

const { t } = textsIn('pt')
const press = (name: string): Promise<void> =>
  act(async () => screen.getByRole('button', { name }).click())
const flip = (name: string): Promise<void> =>
  act(async () => screen.getByRole('switch', { name }).click())
const switches = (): Record<string, boolean> =>
  Object.fromEntries(
    screen
      .queryAllByRole('switch', { hidden: true })
      .map((one) => [
        one.getAttribute('aria-label') ??
          document.getElementById(one.getAttribute('aria-labelledby') ?? '')?.textContent ??
          '',
        one.getAttribute('aria-checked') === 'true'
      ])
  )
const [FOLLOW, COPIED, VALUE, FILTER, PICTURES] = (
  ['liveTitle', 'setCopied', 'setAsksSite', 'filterOn', 'setPictures'] as const
).map((key) => t(key)) as [string, string, string, string, string]

const toTheStep = async (): Promise<void> => {
  render(
    <DialogProvider>
      <SetupWizard only={null} onDone={vi.fn()} />
    </DialogProvider>
  )
  await act(async () => screen.getByRole('button', { name: new RegExp(t('wantBot')) }).click())
  await press(t('next'))
  // Neither the program nor the account is there, and the bot can wait.
  while (!document.querySelector('[data-step="bot"]')) {
    await press(t('skip'))
  }
  await press(t('notNow'))
  await press(t('skip'))
  await press(t('next'))
}
/** The app opens again, with what was saved. */
const openApp = async (): Promise<void> => {
  cleanup()
  useReadyScreen.setState({ open: null, isSettled: false })
  await act(async () => {
    render(
      <DialogProvider>
        <ReadyOffer />
        <ReadyScreen />
      </DialogProvider>
    )
  })
}
const isShown = (): boolean => useReadyScreen.getState().open !== null

firstScreenIsUp()
beforeEach(async () => {
  cleanup()
  localStorage.clear()
  answering.now = false
  pretendThings()
  closeBring()
  await loadPreferences()
  updatePreferences({
    language: 'pt',
    ai: 'claude',
    aiLater: false,
    character: 'none',
    asksName: true,
    setupDone: false,
    readyToPlaySeen: false
  })
  useSettingsPlace.setState({ open: false })
})

it('new person: all comes on, and nothing counts before the button', async () => {
  const asked = pretendThings()
  await toTheStep()
  expect(switches()).toEqual({
    [FOLLOW]: true,
    [COPIED]: true,
    [FILTER]: true,
    [PICTURES]: true
  })
  await flip(COPIED)
  for (const one of Object.values(asked)) {
    expect(one).not.toHaveBeenCalled()
  }
  await press(t('readyGo'))
  expect(asked.filter).toHaveBeenCalledExactlyOnceWith(true)
  // Asked in the screen that says what it is.
  expect(asked.value).not.toHaveBeenCalled()
  expect(asked.follow).toHaveBeenCalledExactlyOnceWith(true)
  expect(asked.copied).toHaveBeenCalledExactlyOnceWith(false)
  // The small window and what the AI may do are nobody's but the person's.
  expect(asked.windows).not.toHaveBeenCalled()
  expect(asked.access).not.toHaveBeenCalled()
  expect(screen.getByText(t('readyPlaySome', { n: 3, total: 4 }))).toBeTruthy()
  await press(t('start'))
  await openApp()
  expect(isShown()).toBe(false)
})

it('closed in the middle: nothing was turned on, and the step comes back as new', async () => {
  const asked = pretendThings()
  await toTheStep()
  await flip(FOLLOW)
  cleanup()
  expect(usePoe2Preferences.getState().setupDone).toBe(false)
  expect(asked.filter).not.toHaveBeenCalled()
  expect(asked.follow).not.toHaveBeenCalled()
  await toTheStep()
  expect(switches()[FOLLOW]).toBe(true)
})

it('without the folder of the game: says so, offers the folder and goes on', async () => {
  const asked = pretendThings({ live: { trouble: 'no-game' }, filter: { folder: 'missing' } })
  await toTheStep()
  expect(screen.getByText(t('readyNoGame'))).toBeTruthy()
  expect(screen.getByText(t('readyNoFilterFolder'))).toBeTruthy()
  expect(screen.getByRole('button', { name: t('liveChooseFolder') })).toBeTruthy()
  await press(t('readyGo'))
  expect(asked.filter).toHaveBeenCalledExactlyOnceWith(true)
  expect(screen.getByRole('heading', { name: t('setupReady').replaceAll('*', '') })).toBeTruthy()
})

it('one that fails is said, and does not hold the person', async () => {
  const asked = pretendThings()
  asked.filter.mockRejectedValue(new Error('no'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await toTheStep()
  await press(t('readyGo'))
  expect(screen.getByRole('alert').textContent).toBe(t('readyFailed'))
  await press(t('readyGo'))
  expect(screen.getByRole('heading', { name: t('setupReady').replaceAll('*', '') })).toBeTruthy()
})

it('what the AI may do starts at today’s choice, and full access asks first', async () => {
  const asked = pretendThings()
  await toTheStep()
  const access = screen.getByRole<HTMLSelectElement>('combobox', { name: t('accessTitle') })
  expect(access.selectedOptions[0]?.textContent).toBe(t('accessAsk'))
  const full = [...access.options].find(({ textContent }) => textContent === t('accessFull'))
  await act(async () => fireEvent.change(access, { target: { value: full?.value } }))
  expect(screen.getByText(t('accessFullRisk'))).toBeTruthy()
  await press(t('accessCancel'))
  await press(t('readyGo'))
  expect(asked.access).not.toHaveBeenCalled()
})

it('a free AI has no access to choose', async () => {
  pretendThings()
  updatePreferences({ ai: 'opencode' })
  await toTheStep()
  expect(screen.queryByRole('combobox')).toBeNull()
  expect(screen.getByText(t('freeOnlyTalks'))).toBeTruthy()
})

const NEVER_ON = { on: false, isOffByChoice: false }
const TURNED_OFF = { on: false, isOffByChoice: true }
const NONE_ON = {
  live: { on: false, untold: false },
  copied: { on: false, asksSite: false, untold: false, siteUntold: false },
  pictures: false
}
// What each version left: the filter and the pictures came with 0.5, following with 0.4.
const ALL_ON = { live: { untold: false }, filter: { on: true } }
it.each<[string, Parameters<typeof pretendThings>[0], string[]]>([
  ['0.3, as it was installed', { filter: NEVER_ON }, [FILTER]],
  ['0.3, copying off', { copied: { on: false }, filter: NEVER_ON }, [COPIED, FILTER]],
  [
    '0.4, following and copying off',
    { live: { on: false }, copied: { on: false }, filter: NEVER_ON },
    [FOLLOW, COPIED, FILTER]
  ],
  ['0.5, all on', ALL_ON, []],
  ['0.5, all off', { ...NONE_ON, filter: TURNED_OFF }, [FOLLOW, COPIED, VALUE, FILTER, PICTURES]],
  ['0.5, only the card over the game off', { ...ALL_ON, over: false }, [COPIED]],
  ['0.5, mixed', { ...ALL_ON, copied: { asksSite: false }, filter: TURNED_OFF }, [VALUE, FILTER]]
])(
  'who comes from %s sees what is off, once, and one click turns on all of it',
  async (_from, told, listed) => {
    updatePreferences({ setupDone: true })
    const asked = pretendThings(told)
    const of = {
      [FOLLOW]: asked.follow,
      [COPIED]: asked.copied,
      [VALUE]: asked.value,
      [FILTER]: asked.filter,
      [PICTURES]: asked.pictures
    }
    await openApp()
    expect(isShown()).toBe(listed.length > 0)
    expect(Object.keys(switches())).toEqual(listed)
    expect(Object.values(switches()).some(Boolean)).toBe(false)
    for (const one of Object.values(asked)) {
      expect(one).not.toHaveBeenCalled()
    }
    if (listed.length > 0) {
      // Also what the person once turned off: the click is their yes.
      await press(t('readyAll'))
    }
    for (const [name, one] of Object.entries(of)) {
      expect(one.mock.calls).toEqual(listed.includes(name) ? [[true]] : [])
    }
    // What the AI may do never grows with it.
    expect(asked.access).not.toHaveBeenCalled()
    await openApp()
    expect(isShown()).toBe(false)
  }
)

it('"Not now" turns nothing on, and lasts through the file and the reset of the choices', async () => {
  updatePreferences({ setupDone: true })
  const asked = pretendThings()
  await openApp()
  await press(t('notNow'))
  expect(asked.filter).not.toHaveBeenCalled()
  resetPreferences()
  const file = JSON.stringify(usePoe2Preferences.getState())
  expect(parsePreferences(file).readyToPlaySeen).toBe(true)
  // Older versions and damaged files never saw it.
  expect(parsePreferences('{"setupDone":true}').readyToPlaySeen).toBe(false)
  expect(parsePreferences('{"readyToPlaySeen":"yes"').readyToPlaySeen).toBe(false)
  await openApp()
  expect(isShown()).toBe(false)
})

it('never covers an answer: it waits for another opening', async () => {
  updatePreferences({ setupDone: true })
  pretendThings()
  answering.now = true
  await openApp()
  expect(isShown()).toBe(false)
  expect(usePoe2Preferences.getState().readyToPlaySeen).toBe(false)
  answering.now = false
  await openApp()
  expect(isShown()).toBe(true)
})

it('says that only the card over the game is off, and turns on just that', async () => {
  updatePreferences({ setupDone: true })
  const asked = pretendThings({ ...ALL_ON, copied: { untold: false }, over: false })
  await openApp()
  expect(screen.getByText(t('readyOnlyOver'))).toBeTruthy()
  await flip(COPIED)
  expect(asked.windows).toHaveBeenCalledExactlyOnceWith({ name: 'over', value: true })
  expect(switches()[COPIED]).toBe(true)
})

it('from Settings it shows all, each one counts at once, and it goes back there', async () => {
  updatePreferences({ setupDone: true, readyToPlaySeen: true })
  const asked = pretendThings(ALL_ON)
  await openApp()
  await act(async () => openReadyScreen())
  expect(Object.keys(switches())).toEqual([FOLLOW, COPIED, VALUE, FILTER, PICTURES])
  await flip(FILTER)
  expect(asked.filter).toHaveBeenCalledExactlyOnceWith(false)
  expect(switches()[FILTER]).toBe(false)
  await press(t('done'))
  expect(useSettingsPlace.getState()).toMatchObject({ open: true, page: 'general' })
})
