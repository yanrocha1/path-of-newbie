import { ipcRenderer } from 'electron'
import { POE2_FORGET_CHANNELS } from '../../shared/poe2/forget-me'
import type { PreloadApi } from '../api-types'

export const poe2ForgetApi = {
  eraseCopies: () => ipcRenderer.invoke(POE2_FORGET_CHANNELS.eraseCopies)
} satisfies PreloadApi['poe2Forget']
