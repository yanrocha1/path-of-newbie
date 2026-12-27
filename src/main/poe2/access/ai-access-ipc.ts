import path from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'
import { isAgentChatPermissionMode } from '../../../shared/agent-launch/permissions/agent-chat-permission-values'
import {
  AI_ACCESS_CHANGED,
  AI_ACCESS_REQUESTS,
  isAiAccessNotice
} from '../../../shared/poe2/ai-access'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import type { PersonFolders } from '../game-files/allowed-folders'
import { AiAccess, setAiAccess } from './ai-access'

function handle(channel: string, answer: (value: unknown) => unknown): void {
  ipcMain.handle(channel, (event, value: unknown) => {
    if (!isOrcaAppWindowRenderer(event.sender)) {
      throw new Error('Unauthorized renderer for AI access IPC')
    }
    return answer(value)
  })
}

/** What the AI may do on its own changes only here, by a click in the app's window. */
export function registerPoe2AiAccessHandlers(person: PersonFolders): AiAccess {
  const access = new AiAccess({
    userDataDir: app.getPath('userData'),
    places: {
      homes: person.homes,
      appData: person.appData,
      program: app.isPackaged ? path.dirname(app.getPath('exe')) : undefined
    },
    cwd: () => `${app.getPath('userData')}/floating-workspace`,
    onChanged: (state) => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
          window.webContents.send(AI_ACCESS_CHANGED, state)
        }
      }
    }
  })
  setAiAccess(access)
  handle(AI_ACCESS_REQUESTS.getState, () => access.state())
  handle(AI_ACCESS_REQUESTS.setNewChatMode, (mode) => {
    if (!isAgentChatPermissionMode(mode)) {
      throw new Error('Unknown access mode')
    }
    access.setNewChatMode(mode)
  })
  handle(AI_ACCESS_REQUESTS.told, (notices) => {
    if (!Array.isArray(notices) || !notices.every(isAiAccessNotice)) {
      throw new Error('Unknown access notice')
    }
    access.told(notices)
  })
  return access
}
