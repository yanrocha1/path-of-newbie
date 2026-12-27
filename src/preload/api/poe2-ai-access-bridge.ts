import { ipcRenderer } from 'electron'
import {
  AI_ACCESS_CHANGED,
  AI_ACCESS_REQUESTS,
  type AiAccessState
} from '../../shared/poe2/ai-access'
import type { PreloadApi } from '../api-types'

export const poe2AiAccessApi = {
  getState: () => ipcRenderer.invoke(AI_ACCESS_REQUESTS.getState),
  setNewChatMode: (mode) => ipcRenderer.invoke(AI_ACCESS_REQUESTS.setNewChatMode, mode),
  told: (notices) => ipcRenderer.invoke(AI_ACCESS_REQUESTS.told, notices),
  onChanged: (callback) => {
    const listener = (_event: unknown, state: AiAccessState): void => callback(state)
    ipcRenderer.on(AI_ACCESS_CHANGED, listener)
    return () => ipcRenderer.removeListener(AI_ACCESS_CHANGED, listener)
  }
} satisfies PreloadApi['poe2AiAccess']
