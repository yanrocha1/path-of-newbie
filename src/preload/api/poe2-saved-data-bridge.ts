import { ipcRenderer } from 'electron'
import { POE2_SAVED_DATA_CHANNELS } from '../../shared/poe2/saved-data'
import type { PreloadApi } from '../api-types'

export const poe2SavedDataApi = {
  get: () => ipcRenderer.invoke(POE2_SAVED_DATA_CHANNELS.get),
  goBack: () => ipcRenderer.invoke(POE2_SAVED_DATA_CHANNELS.goBack),
  leave: () => ipcRenderer.invoke(POE2_SAVED_DATA_CHANNELS.leave)
} satisfies PreloadApi['poe2SavedData']
