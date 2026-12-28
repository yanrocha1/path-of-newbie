import { ipcRenderer } from 'electron'
import { POE2_TO_GAME_CHANNELS } from '../../shared/poe2/to-game'
import type { PreloadApi } from '../api-types'

export const poe2ToGameApi = {
  look: () => ipcRenderer.invoke(POE2_TO_GAME_CHANNELS.look),
  save: (request) => ipcRenderer.invoke(POE2_TO_GAME_CHANNELS.save, request),
  choices: () => ipcRenderer.invoke(POE2_TO_GAME_CHANNELS.choices),
  choose: (choice) => ipcRenderer.invoke(POE2_TO_GAME_CHANNELS.choose, choice)
} satisfies PreloadApi['poe2ToGame']
