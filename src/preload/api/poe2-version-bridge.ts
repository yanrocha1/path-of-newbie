import { ipcRenderer } from 'electron'
import { POE2_VERSION_CHANNELS, type VersionState } from '../../shared/poe2/app-version'
import type { PreloadApi } from '../api-types'

export const poe2VersionApi = {
  get: () => ipcRenderer.invoke(POE2_VERSION_CHANNELS.get),
  setOn: (on) => ipcRenderer.invoke(POE2_VERSION_CHANNELS.setOn, on),
  askNow: () => ipcRenderer.invoke(POE2_VERSION_CHANNELS.askNow),
  download: () => ipcRenderer.invoke(POE2_VERSION_CHANNELS.download),
  checkFile: () => ipcRenderer.invoke(POE2_VERSION_CHANNELS.checkFile),
  dismiss: () => ipcRenderer.invoke(POE2_VERSION_CHANNELS.dismiss),
  step: (press) => ipcRenderer.invoke(POE2_VERSION_CHANNELS.step, press),
  onChanged: (callback) => {
    const listener = (_event: unknown, state: VersionState): void => callback(state)
    ipcRenderer.on(POE2_VERSION_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_VERSION_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Version']
