import { lstat } from 'node:fs/promises'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import {
  POE2_TO_GAME_CHANNELS,
  toGameRequest,
  type ToGameAnswer,
  type ToGameSaved
} from '../../../shared/poe2/to-game'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import type { Poe2BuildStore } from '../build/build-store'
import { PLANNER_FOLDERS } from '../build/found-builds'
import { plannerGameDataReader } from '../build/planner-game-data'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { ToGameDesk } from './to-game-desk'

function assertAppRenderer(sender: Electron.WebContents): void {
  if (!isOrcaAppWindowRenderer(sender)) {
    throw new Error('Unauthorized renderer for PoE 2 to-game IPC')
  }
}

/** The game's own folder of builds, or as near to it as there is one. */
async function startingFolder(documents: string): Promise<string> {
  for (let depth = PLANNER_FOLDERS.length; depth > 0; depth -= 1) {
    const folder = path.join(documents, ...PLANNER_FOLDERS.slice(0, depth))
    if (
      await lstat(folder).then(
        (found) => found.isDirectory(),
        () => false
      )
    ) {
      return folder
    }
  }
  return documents
}

/** Registers the way back to the game. Only the app's own window asks, after the person's click, and
 *  the folder is the one they pick in the system's window. */
export function registerPoe2ToGameHandlers(store: Poe2BuildStore): void {
  const gameData = plannerGameDataReader(getPobEngineResourcePaths().pobRoot)
  const desk = new ToGameDesk({ store, gameData })

  ipcMain.handle(POE2_TO_GAME_CHANNELS.look, (event): Promise<ToGameAnswer> => {
    assertAppRenderer(event.sender)
    return desk.look()
  })

  ipcMain.handle(POE2_TO_GAME_CHANNELS.save, (event, raw: unknown): Promise<ToGameSaved> => {
    assertAppRenderer(event.sender)
    const request = toGameRequest(raw)
    if (!request) {
      throw new Error('Invalid PoE 2 to-game request')
    }
    return desk.save(request, async () => {
      const options: Electron.OpenDialogOptions = {
        defaultPath: await startingFolder(app.getPath('documents')),
        properties: ['openDirectory', 'createDirectory']
      }
      const owner = BrowserWindow.fromWebContents(event.sender)
      const picked = owner
        ? await dialog.showOpenDialog(owner, options)
        : await dialog.showOpenDialog(options)
      return picked.canceled ? null : (picked.filePaths[0] ?? null)
    })
  })
}
