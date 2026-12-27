import type { BrowserWindow } from 'electron'
import type { GlanceView } from '../../../shared/poe2/windows/glance'
import type { PlayingAct } from '../../../shared/poe2/windows/playing-acts'
import { POE2_WINDOWS_CHANNELS } from '../../../shared/poe2/windows/windows-state'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import { showApp } from './glance-window'

export function sendView(window: BrowserWindow | null, view: () => GlanceView): void {
  // A minimized window draws nothing; it is told once when it comes back.
  if (window && !window.isDestroyed() && !window.isMinimized()) {
    window.webContents.send(POE2_WINDOWS_CHANNELS.looked, view())
  }
}

/** What was pressed on the panel in another window happens in the app. */
export function tellPlaying(act: PlayingAct): void {
  // These two show something there.
  if (act.name === 'playing-open' || act.name === 'playing-copied') {
    showApp()
  }
  sendToTrustedUIRenderer(POE2_WINDOWS_CHANNELS.playing, act)
}
