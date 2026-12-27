// The person's own key in the first run and in the settings. Keys, models and answers are made up.
import type { ApiKeysState, KeyTestResult } from '../../../../shared/poe2/api-keys/api-keys'
import type { KeyProviderId } from '../../../../shared/poe2/api-keys/providers'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useModelLists } from '../chat/model-lists'
import { textsIn } from '../i18n/texts'
import { pause, prepare } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import {
  updatePreferences,
  usePoe2Preferences,
  type Poe2Language
} from '../preferences/preferences-store'
import { SettingsWindow } from '../settings/SettingsWindow'
import { openSettings } from '../settings/settings-place'
import { SetupWizard } from '../setup/SetupWizard'
import { DialogProvider } from '../shell/dialog'
import { useApiKeys } from './api-keys-store'
import { KEY_PROVIDER_FACTS } from '../../../../shared/poe2/api-keys/providers'
import { pretendApiKeys } from './pretend-keys.fixture-data'
import '../styles/poe2-theme.css'
import '../styles/poe2-base.css'
import '../styles/poe2-edges.css'
import '../styles/poe2-controls.css'
import '../styles/poe2-shell.css'

type Scene = {
  language?: Poe2Language
  where: 'setup' | 'settings'
  provider?: KeyProviderId
  /** Typed and tested, with this end. */
  tested?: KeyTestResult
  search?: string
  picks?: boolean
  opensSafe?: boolean
  state?: ApiKeysState
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))
const NONE: ApiKeysState = { keys: [], active: null, canKeep: true }

function write(field: HTMLInputElement | null, text: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, text)
  field?.dispatchEvent(new Event('input', { bubbles: true }))
}

function press(text: string): void {
  const found = [
    ...document.querySelectorAll<HTMLElement>('button, .key-whose label, .key-models label')
  ].find((each) => each.textContent?.trim().startsWith(text) && !each.matches(':disabled'))
  found?.click()
}

const scene = (told: Scene) =>
  defineFixture({
    setup: () => {
      const { language = 'pt', where, state = NONE, tested = 'works' } = told
      prepare({ character: 'none', language, card: null })
      pretendAlso(pretendApiKeys({ state, result: tested }))
      Reflect.set(window.api, 'preflight', {
        ...window.api.preflight,
        refreshAgents: async () => ({ agents: ['opencode', 'opencode2'] }),
        detectAgents: async () => ['opencode', 'opencode2']
      })
      useApiKeys.setState({ state: null })
      useModelLists.setState({}, true)
      updatePreferences({ ai: 'key', aiLater: false })
      if (where === 'settings') {
        openSettings('accounts')
      }
    },
    interact: async () => {
      const { t } = textsIn(told.language ?? 'pt')
      await pause()
      if (told.where === 'setup' && told.provider) {
        press(t('next'))
        await wait(600)
      }
      if (told.provider) {
        press(KEY_PROVIDER_FACTS[told.provider].name)
        await wait(200)
      }
      if (told.tested) {
        write(document.querySelector('.code-field input'), 'chave-inventada-0000-1234')
        await wait(100)
        press(t('keyTest'))
        await wait(700)
      }
      if (told.search) {
        write(document.querySelector('.key-search input'), told.search)
        await wait(200)
      }
      if (told.picks) {
        document.querySelector<HTMLElement>('.key-models label')?.click()
        await wait(300)
      }
      if (told.opensSafe) {
        document.querySelector<HTMLElement>('.key-panel summary')?.click()
        await wait(100)
      }
      if (told.where === 'settings') {
        document.querySelector('.key-panel')?.scrollIntoView({ block: 'center' })
        await wait(200)
      }
    },
    render: () => (
      <div className="poe2" style={{ position: 'fixed', inset: 0 }}>
        <DialogProvider>
          {told.where === 'setup' ? (
            <SetupWizard only="ai" onDone={() => usePoe2Preferences.setState({})} />
          ) : (
            <SettingsWindow />
          )}
        </DialogProvider>
      </div>
    )
  })

const KEPT: ApiKeysState = {
  keys: [
    { provider: 'deepseek', lastFour: '1234' },
    { provider: 'openrouter', lastFour: '5678' }
  ],
  active: 'deepseek',
  canKeep: true
}

export const choosing = scene({ where: 'setup' })
export const pasting = scene({ where: 'setup', provider: 'deepseek' })
export const wrongKey = scene({ where: 'setup', provider: 'deepseek', tested: 'wrongKey' })
export const noCredit = scene({ where: 'setup', provider: 'openrouter', tested: 'noCredit' })
export const limit = scene({ where: 'setup', provider: 'google', tested: 'limit' })
export const offline = scene({ where: 'setup', provider: 'google', tested: 'offline' })
export const works = scene({ where: 'setup', provider: 'google', tested: 'works' })
export const searching = scene({
  where: 'setup',
  provider: 'openrouter',
  tested: 'works',
  search: 'brejo'
})
export const settings = scene({ where: 'settings', state: KEPT, picks: true, opensSafe: true })
export const cannotLock = scene({
  where: 'setup',
  provider: 'deepseek',
  state: { ...NONE, canKeep: false }
})
export const worksEnglish = scene({
  language: 'en',
  where: 'setup',
  provider: 'google',
  tested: 'works'
})
export const settingsEnglish = scene({
  language: 'en',
  where: 'settings',
  state: KEPT,
  picks: true,
  opensSafe: true
})
