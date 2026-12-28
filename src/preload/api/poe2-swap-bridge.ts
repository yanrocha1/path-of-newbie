import { ipcRenderer } from 'electron'
import { POE2_SWAP_CHANNELS } from '../../shared/poe2/swap'
import type { PreloadApi } from '../api-types'

export const poe2SwapApi = {
  check: (request) => ipcRenderer.invoke(POE2_SWAP_CHANNELS.check, request),
  accept: (id) => ipcRenderer.invoke(POE2_SWAP_CHANNELS.accept, id),
  undo: (id) => ipcRenderer.invoke(POE2_SWAP_CHANNELS.undo, id),
  refused: (id, reason) => ipcRenderer.invoke(POE2_SWAP_CHANNELS.refused, id, reason)
} satisfies PreloadApi['poe2Swap']
