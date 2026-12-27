import { ipcRenderer } from 'electron'
import { POE2_SESSION_HELP_CHANNELS, type SessionHelp } from '../../shared/poe2/session-help'
import type { PreloadApi } from '../api-types'

export const poe2SessionHelpApi = {
  get: () => ipcRenderer.invoke(POE2_SESSION_HELP_CHANNELS.get),
  look: () => ipcRenderer.invoke(POE2_SESSION_HELP_CHANNELS.look),
  setFilter: (on) => ipcRenderer.invoke(POE2_SESSION_HELP_CHANNELS.setFilter, on),
  setBase: (id) => ipcRenderer.invoke(POE2_SESSION_HELP_CHANNELS.setBase, id),
  clean: (change) => ipcRenderer.invoke(POE2_SESSION_HELP_CHANNELS.clean, change),
  neverSink: (press) => ipcRenderer.invoke(POE2_SESSION_HELP_CHANNELS.neverSink, press),
  setVendors: (on) => ipcRenderer.invoke(POE2_SESSION_HELP_CHANNELS.setVendors, on),
  seen: (what) => ipcRenderer.invoke(POE2_SESSION_HELP_CHANNELS.seen, what),
  onChanged: (callback) => {
    const listener = (_event: unknown, state: SessionHelp): void => callback(state)
    ipcRenderer.on(POE2_SESSION_HELP_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_SESSION_HELP_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2SessionHelp']
