import { ipcRenderer } from 'electron'
import { POE2_PATH_CHANNELS } from '../../shared/poe2/paths/path-ipc'
import type { PreloadApi } from '../api-types'

export const poe2PathApi = {
  list: (build) => ipcRenderer.invoke(POE2_PATH_CHANNELS.list, build),
  get: (path) => ipcRenderer.invoke(POE2_PATH_CHANNELS.get, path),
  use: (build, path) => ipcRenderer.invoke(POE2_PATH_CHANNELS.use, build, path),
  keep: (path) => ipcRenderer.invoke(POE2_PATH_CHANNELS.keep, path),
  undo: (path) => ipcRenderer.invoke(POE2_PATH_CHANNELS.undo, path),
  code: (path) => ipcRenderer.invoke(POE2_PATH_CHANNELS.code, path),
  forgetOffers: () => ipcRenderer.invoke(POE2_PATH_CHANNELS.forgetOffers),
  rename: (build, path, name) => ipcRenderer.invoke(POE2_PATH_CHANNELS.rename, build, path, name),
  remove: (build, path) => ipcRenderer.invoke(POE2_PATH_CHANNELS.remove, build, path),
  compare: (build, before, after) =>
    ipcRenderer.invoke(POE2_PATH_CHANNELS.compare, build, before, after),
  onChanged: (callback) => {
    const listener = (_event: unknown, build: string): void => callback(build)
    ipcRenderer.on(POE2_PATH_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_PATH_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Path']
