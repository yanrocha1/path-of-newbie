import { BrowserWindow, dialog, ipcMain } from 'electron'
import { POE2_LIVE_CHANNELS } from '../../../shared/poe2/live'
import { gameLogIn } from './find-game-log'
import type { LiveDesk } from './live-desk-type'
import { onlyApp, quietly } from './live-ipc-guards'

/** The person shows where the game is, when the app did not find it by itself. */
export function registerChooseFolder(
  desk: Pick<LiveDesk, 'state'>,
  useLog: (log: Awaited<ReturnType<typeof gameLogIn>>) => Promise<unknown>
): void {
  ipcMain.handle(POE2_LIVE_CHANNELS.chooseFolder, async (event) => {
    onlyApp(event)
    const owner = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = { properties: ['openDirectory'] }
    const picked = owner
      ? await dialog.showOpenDialog(owner, options)
      : await dialog.showOpenDialog(options)
    const folder = picked.filePaths[0]
    if (!picked.canceled && folder) {
      await quietly(useLog(await gameLogIn(folder)))
    }
    return desk.state()
  })
}
