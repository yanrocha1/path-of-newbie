import { ipcRenderer } from 'electron'
import { POE2_ANTIGRAVITY_CHANNELS } from '../../shared/poe2/antigravity'
import type { PreloadApi } from '../api-types'

export const poe2AntigravityApi = {
  signIn: () => ipcRenderer.invoke(POE2_ANTIGRAVITY_CHANNELS.signIn),
  cancel: () => ipcRenderer.invoke(POE2_ANTIGRAVITY_CHANNELS.cancel)
} satisfies PreloadApi['poe2Antigravity']
