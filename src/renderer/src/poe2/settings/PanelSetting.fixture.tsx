// The one setting of the window over the game, in the settings.
import { defineFixture } from '../../component-fixtures/component-fixture'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { DialogProvider } from '../shell/dialog'
import { noWindows } from '../windows/pretend-windows.fixture-data'
import { useWindows } from '../windows/windows-store'
import { openSettings } from './settings-place'
import { SettingsWindow } from './SettingsWindow'
import '../styles/every-look.css'

const setting = (language: 'pt' | 'en', isTaken = false): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => {
      usePoe2Preferences.setState({ language, setupDone: true, readyToPlaySeen: true })
      pretendMain({})
      useWindows.setState({ state: { ...noWindows, panelKeyTaken: isTaken } })
      openSettings('general')
    },
    interact: async () => {
      for (let tries = 0; tries < 20; tries += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100))
        document.querySelector('.panel-setting')?.scrollIntoView({ block: 'center' })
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

export const panel = setting('pt')
export const english = setting('en')
export const taken = setting('pt', true)
