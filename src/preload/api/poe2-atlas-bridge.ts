import { ipcRenderer } from 'electron'
import { POE2_ATLAS_CHANNELS, type AtlasAsked } from '../../shared/poe2/atlas/atlas-ipc'
import type { PreloadApi } from '../api-types'

export const poe2AtlasApi = {
  getData: () => ipcRenderer.invoke(POE2_ATLAS_CHANNELS.getData),
  readPoints: () => ipcRenderer.invoke(POE2_ATLAS_CHANNELS.readPoints),
  keepPoints: (text, forgetting) =>
    ipcRenderer.invoke(POE2_ATLAS_CHANNELS.keepPoints, text, forgetting),
  onAsked: (callback) => {
    const listener = (_event: unknown, asked: AtlasAsked): void => callback(asked)
    ipcRenderer.on(POE2_ATLAS_CHANNELS.asked, listener)
    return () => ipcRenderer.removeListener(POE2_ATLAS_CHANNELS.asked, listener)
  },
  answered: (id, answer) => ipcRenderer.invoke(POE2_ATLAS_CHANNELS.answered, id, answer)
} satisfies PreloadApi['poe2Atlas']
