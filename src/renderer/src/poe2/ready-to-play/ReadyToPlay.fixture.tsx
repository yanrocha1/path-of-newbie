// What helps while playing: the step of the first run, the screen of who updates and the one Settings
// opens. All of it is invented.
import { LIVE_OFF, type LiveState } from '../../../../shared/poe2/live'
import { NO_SESSION_HELP, type FilterState } from '../../../../shared/poe2/session-help'
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { AiId } from '../ai/ai-registry'
import { closeBring } from '../bring/bring-store'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { textsIn } from '../i18n/texts'
import { useLive } from '../live/live-store'
import { usePicturesSetting } from '../pictures/pictures-setting'
import { CARD, Full, inApp, pause, prepare } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import {
  updatePreferences,
  usePoe2Preferences,
  type Poe2Language
} from '../preferences/preferences-store'
import { useSessionHelp } from '../session-help/session-help-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useWindows } from '../windows/windows-store'
import { forgetDraft } from './ready-draft'
import { openReadyScreen, useReadyScreen } from './ready-screen'

type Told = {
  screen: 'step' | 'updated' | 'asked' | 'app'
  language?: Poe2Language
  ai?: AiId
  withoutAi?: boolean
  live?: Partial<LiveState>
  copied?: boolean
  asksSite?: boolean
  pictures?: boolean
  filter?: Partial<FilterState>
}

const showing = (told: Told): ReturnType<typeof defineFixture> => {
  const { screen, language = 'pt', ai = 'claude', withoutAi, live, filter } = told
  const { copied = true, asksSite = true, pictures = true } = told
  const isStep = screen === 'step'
  const begin = (): void => {
    prepare({
      over: isStep ? 'first-use' : undefined,
      character: isStep ? 'none' : 'build',
      language,
      card: null,
      withoutAi
    })
    const following: LiveState = { ...LIVE_OFF, on: true, untold: true, ...live }
    const copying = { on: copied, broken: false, asksSite, card: null }
    const helping = {
      ...NO_SESSION_HELP,
      filter: { ...NO_SESSION_HELP.filter, folder: 'found' as const, ...filter }
    }
    pretendAlso({
      poe2Live: { get: async () => following },
      poe2CopiedItem: { get: async () => copying },
      poe2SessionHelp: { get: async () => helping, look: async () => helping },
      poe2Pictures: { isOn: async () => pictures }
    })
    useLive.setState({ state: following, seenTrouble: null })
    useCopiedItem.setState({ state: copying })
    useSessionHelp.setState({ state: helping, seenTrouble: null })
    void window.api.poe2Windows.get().then((state) => useWindows.setState({ state }))
    usePicturesSetting.setState({ on: pictures })
    updatePreferences({ asksName: true, nickname: '', ai })
    forgetDraft()
    closeBring()
    useReadyScreen.setState({ open: screen === 'updated' ? 'updated' : null, isSettled: true })
    if (screen === 'asked') {
      openReadyScreen()
    }
  }
  return defineFixture({
    setup: begin,
    interact: async () => {
      await pause()
      begin()
      await pause()
      if (!isStep) {
        return
      }
      const { t } = textsIn(language)
      const stepNow = (): string | null | undefined =>
        document.querySelector('.setup')?.getAttribute('data-step')
      const cards = document.querySelectorAll<HTMLElement>('.setup-two > button')
      cards[withoutAi ? 1 : 0]?.click()
      await pause()
      for (let at = 0; at < 6 && stepNow() !== 'play'; at++) {
        const buttons = [...document.querySelectorAll<HTMLElement>('.setup > main > footer button')]
        const later = buttons.find(({ textContent }) => textContent === t('notNow'))
        ;(later ?? buttons[0])?.click()
        await pause()
      }
      if (stepNow() !== 'play') {
        throw new Error(`The way led to another step, with ${usePoe2Preferences.getState().ai}`)
      }
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

const OFF = {
  live: { on: false, untold: false },
  copied: false,
  asksSite: false,
  pictures: false
} as const

export const step = showing({ screen: 'step', filter: { under: 'Exemplo' } })
export const stepEnglish = showing({ screen: 'step', language: 'en' })
export const stepWithoutFolder = showing({
  screen: 'step',
  live: { trouble: 'no-game' },
  filter: { folder: 'missing' }
})
export const stepWithoutAi = showing({ screen: 'step', withoutAi: true })
export const stepFreeAi = showing({ screen: 'step', ai: 'opencode' })
export const updated = showing({ screen: 'updated', asksSite: false })
export const updatedOnlyFilter = showing({ screen: 'updated' })
export const updatedAllOff = showing({ screen: 'updated', ...OFF })
export const asked = showing({ screen: 'asked', filter: { under: 'Exemplo' } })

/** The AI needed to know the person, who follows nothing. */
export const aiMissed = showing({
  screen: 'app',
  live: { on: false, untold: false, aiMissed: true }
})
export const settings = inApp({
  over: 'settings',
  copiedOn: false,
  asksSite: true,
  press: ['Geral']
})
/** A copied item with the search of its value turned off. */
export const valueOff = inApp({ isNew: true, asksSite: false, card: CARD })
