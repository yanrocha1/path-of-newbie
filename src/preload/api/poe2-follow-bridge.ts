import { ipcRenderer } from 'electron'
import { POE2_FOLLOW_CHANNELS, type FollowState } from '../../shared/poe2/followed-build'
import type { PreloadApi } from '../api-types'

export const poe2FollowApi = {
  get: () => ipcRenderer.invoke(POE2_FOLLOW_CHANNELS.get),
  setOn: (on) => ipcRenderer.invoke(POE2_FOLLOW_CHANNELS.setOn, on),
  readNow: () => ipcRenderer.invoke(POE2_FOLLOW_CHANNELS.readNow),
  take: (id) => ipcRenderer.invoke(POE2_FOLLOW_CHANNELS.take, id),
  keep: (id) => ipcRenderer.invoke(POE2_FOLLOW_CHANNELS.keep, id),
  onChanged: (callback) => {
    const listener = (_event: unknown, state: FollowState): void => callback(state)
    ipcRenderer.on(POE2_FOLLOW_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_FOLLOW_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Follow']
