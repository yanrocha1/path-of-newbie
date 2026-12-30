import { ipcRenderer } from 'electron'
import { POE2_COUNT_CHANNELS, type CountState } from '../../shared/poe2/count'
import type { PreloadApi } from '../api-types'

export const poe2CountApi = {
  get: () => ipcRenderer.invoke(POE2_COUNT_CHANNELS.get),
  setOn: (on) => ipcRenderer.invoke(POE2_COUNT_CHANNELS.setOn, on),
  shown: () => ipcRenderer.invoke(POE2_COUNT_CHANNELS.shown),
  close: () => ipcRenderer.invoke(POE2_COUNT_CHANNELS.close),
  onChanged: (callback) => {
    const listener = (_event: unknown, state: CountState): void => callback(state)
    ipcRenderer.on(POE2_COUNT_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_COUNT_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Count']
