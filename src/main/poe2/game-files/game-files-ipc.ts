import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import {
  GAME_FILES_CHANGED,
  GAME_FILES_REQUESTS,
  isGameFilesMode,
  type AddFolderResult
} from '../../../shared/poe2/game-files'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { chatOfAccess } from '../access/ai-access'
import { registerPoe2AiAccessHandlers } from '../access/ai-access-ipc'
import { appPersonFolders } from './app-person-folders'
import { GameFiles, setGameFiles } from './game-files'

function handle(
  channel: string,
  answer: (value: unknown, sender: Electron.WebContents) => unknown
): void {
  ipcMain.handle(channel, (event, value: unknown) => {
    if (!isOrcaAppWindowRenderer(event.sender)) {
      throw new Error('Unauthorized renderer for game files IPC')
    }
    return answer(value, event.sender)
  })
}

/** The only place where reading files is allowed or cut, always by a click in the app's window. */
export function registerPoe2GameFilesHandlers(): void {
  const person = appPersonFolders()
  const access = registerPoe2AiAccessHandlers(person)
  const gameFiles = new GameFiles({
    userDataDir: app.getPath('userData'),
    person,
    onFolders: (folders) => access.setFreeFolders(folders),
    ofChat: (sessionId) => {
      const chat = chatOfAccess(sessionId)
      const mode = access.modeOf(chat)
      return access.owesFreeModelNotice(chat)
        ? 'closed'
        : mode === 'full-access' || mode === 'auto'
          ? 'open'
          : null
    },
    onChanged: (state) => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
          window.webContents.send(GAME_FILES_CHANGED, state)
        }
      }
    }
  })
  setGameFiles(gameFiles)
  void gameFiles.announceFolders()

  handle(GAME_FILES_REQUESTS.getState, () => gameFiles.state())
  handle(GAME_FILES_REQUESTS.setMode, (mode) => {
    if (!isGameFilesMode(mode)) {
      throw new Error('Unknown game files choice')
    }
    return gameFiles.setMode(mode)
  })
  handle(GAME_FILES_REQUESTS.addFolder, async (_value, sender): Promise<AddFolderResult> => {
    const owner = BrowserWindow.fromWebContents(sender)
    const options: Electron.OpenDialogOptions = { properties: ['openDirectory'] }
    const picked = owner
      ? await dialog.showOpenDialog(owner, options)
      : await dialog.showOpenDialog(options)
    const folder = picked.filePaths[0]
    return picked.canceled || !folder
      ? { ok: false, reason: 'cancelled' }
      : gameFiles.addFolder(folder)
  })
  handle(GAME_FILES_REQUESTS.removeFolder, (folder) => {
    if (typeof folder !== 'string') {
      throw new Error('Unknown folder')
    }
    return gameFiles.removeFolder(folder)
  })
  handle(GAME_FILES_REQUESTS.dismiss, () => gameFiles.dismiss())
}
