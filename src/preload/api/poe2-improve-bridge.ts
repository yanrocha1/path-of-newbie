import { ipcRenderer } from 'electron'
import { POE2_IMPROVE_CHANNELS, type ImproveState } from '../../shared/poe2/improve'
import type { PreloadApi } from '../api-types'

export const poe2ImproveApi = {
  start: () => ipcRenderer.invoke(POE2_IMPROVE_CHANNELS.start),
  stop: () => ipcRenderer.invoke(POE2_IMPROVE_CHANNELS.stop),
  get: () => ipcRenderer.invoke(POE2_IMPROVE_CHANNELS.get),
  onChanged: (callback) => {
    const listener = (_event: unknown, state: ImproveState): void => callback(state)
    ipcRenderer.on(POE2_IMPROVE_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_IMPROVE_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Improve']
