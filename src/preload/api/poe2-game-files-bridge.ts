import { ipcRenderer } from 'electron'
import {
  GAME_FILES_CHANGED,
  GAME_FILES_REQUESTS,
  type GameFilesState
} from '../../shared/poe2/game-files'
import type { PreloadApi } from '../api-types'

export const poe2GameFilesApi = {
  getState: () => ipcRenderer.invoke(GAME_FILES_REQUESTS.getState),
  setMode: (mode) => ipcRenderer.invoke(GAME_FILES_REQUESTS.setMode, mode),
  addFolder: () => ipcRenderer.invoke(GAME_FILES_REQUESTS.addFolder),
  removeFolder: (folder) => ipcRenderer.invoke(GAME_FILES_REQUESTS.removeFolder, folder),
  dismiss: () => ipcRenderer.invoke(GAME_FILES_REQUESTS.dismiss),
  onChanged: (callback) => {
    const listener = (_event: unknown, state: GameFilesState): void => callback(state)
    ipcRenderer.on(GAME_FILES_CHANGED, listener)
    return () => ipcRenderer.removeListener(GAME_FILES_CHANGED, listener)
  }
} satisfies PreloadApi['poe2GameFiles']
