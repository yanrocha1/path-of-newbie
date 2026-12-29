import { defineFixture } from '../../component-fixtures/component-fixture'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { DialogProvider } from '../shell/dialog'
import { textsIn } from '../i18n/texts'
import { SettingsWindow } from './SettingsWindow'
import { openSettings } from './settings-place'
import '../styles/poe2-theme.css'
import '../styles/poe2-base.css'
import '../styles/poe2-edges.css'
import '../styles/poe2-controls.css'
import '../styles/poe2-shell.css'

function about(language: 'pt' | 'en', isReading: boolean) {
  return defineFixture({
    setup: () => {
      usePoe2Preferences.setState({ language, setupDone: true, readyToPlaySeen: true })
      openSettings('about')
      pretendMain({})
    },
    interact: async () => {
      const { t } = textsIn(language)
      const link = [...document.querySelectorAll<HTMLButtonElement>('.settings-body button')].find(
        (button) => button.textContent === t('termsOfUse')
      )
      if (isReading) {
        link?.click()
      }
    },
    render: () => (
      <div className="poe2" style={{ position: 'fixed', inset: 0 }}>
        <DialogProvider>
          <SettingsWindow />
        </DialogProvider>
      </div>
    )
  })
}

export const link = about('pt', false)
export const portuguese = about('pt', true)
export const english = about('en', true)
