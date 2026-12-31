import type { CopyOpens } from '../../../../shared/poe2/windows/whole'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { DialogProvider } from '../shell/dialog'
import { noWindows } from '../windows/pretend-windows.fixture-data'
import { useWindows } from '../windows/windows-store'
import { SettingsWindow } from './SettingsWindow'
import { openSettings } from './settings-place'
import '../styles/every-look.css'

/** What a copy opens in the game, among the other settings of the copied item. */
function setting(language: 'pt' | 'en', opens: CopyOpens, isTaken = false) {
  return defineFixture({
    setup: () => {
      usePoe2Preferences.setState({ language, setupDone: true, readyToPlaySeen: true })
      pretendMain({})
      useCopiedItem.setState({ state: { on: true, broken: false, asksSite: true, card: null } })
      useWindows.setState({
        state: {
          ...noWindows,
          whole: { ...noWindows.whole, opens },
          wholeKeyOf: isTaken ? 'other' : null
        }
      })
      openSettings('general')
    },
    interact: async () => {
      for (let tries = 0; tries < 40; tries += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100))
        document.querySelector('.copy-versions')?.scrollIntoView({ block: 'center' })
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

export const simple = setting('pt', 'card')
export const medium = setting('pt', 'column')
export const whole = setting('pt', 'whole')
export const english = setting('en', 'whole')
export const taken = setting('pt', 'card', true)
