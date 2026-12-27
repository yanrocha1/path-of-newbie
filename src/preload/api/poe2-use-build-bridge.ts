import { ipcRenderer } from 'electron'
import { POE2_USE_BUILD_CHANNELS } from '../../shared/poe2/use-build'
import type { PreloadApi } from '../api-types'

export const poe2UseBuildApi = {
  get: (id) => ipcRenderer.invoke(POE2_USE_BUILD_CHANNELS.get, id),
  use: (id) => ipcRenderer.invoke(POE2_USE_BUILD_CHANNELS.use, id),
  goBack: (id) => ipcRenderer.invoke(POE2_USE_BUILD_CHANNELS.goBack, id),
  moves: () => ipcRenderer.invoke(POE2_USE_BUILD_CHANNELS.moves),
  moved: (id) => ipcRenderer.invoke(POE2_USE_BUILD_CHANNELS.moved, id),
  onChanged: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on(POE2_USE_BUILD_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_USE_BUILD_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2UseBuild']
