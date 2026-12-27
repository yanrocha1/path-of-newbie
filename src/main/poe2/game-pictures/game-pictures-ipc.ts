import { app, BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { POE2_PICTURES_CHANNELS, readPictureKey } from '../../../shared/poe2/game-pictures'
import { isTrustedUIRenderer, isTrustedUIRendererMainFrame } from '../../ipc/ui'
import { getMainHttpClient } from '../../network/http-client'
import { glanceWindowOf } from '../windows/poe2-windows'
import { gamePictures } from './game-pictures'

function onlyApp(event: IpcMainInvokeEvent): void {
  if (!isTrustedUIRendererMainFrame(event)) {
    throw new Error('Blocked by Path of Newbie: only the app window may do this')
  }
}

/** The small windows show the same gems and pieces. */
function onlyOurs(event: IpcMainInvokeEvent): void {
  if (!glanceWindowOf(event.sender) || event.senderFrame !== event.sender.mainFrame) {
    onlyApp(event)
  }
}

/** With `gamePictures` off in app-identity.json there is nobody to ask. */
export function registerPoe2GamePictures(allowed = POE2_APP_IDENTITY.gamePictures): void {
  if (!allowed) {
    return
  }
  const pictures = gamePictures(app.getPath('userData'), (url, init) =>
    getMainHttpClient().fetch(url, init)
  )
  ipcMain.handle(POE2_PICTURES_CHANNELS.get, (event, raw: unknown) => {
    onlyOurs(event)
    return pictures.get(readPictureKey(raw))
  })
  ipcMain.handle(POE2_PICTURES_CHANNELS.isOn, (event) => {
    onlyApp(event)
    return pictures.isOn()
  })
  ipcMain.handle(POE2_PICTURES_CHANNELS.setOn, async (event, raw: unknown) => {
    onlyApp(event)
    if (typeof raw !== 'boolean') {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    await pictures.setOn(raw)
    for (const { webContents } of BrowserWindow.getAllWindows()) {
      if (isTrustedUIRenderer(webContents) || glanceWindowOf(webContents)) {
        webContents.send(POE2_PICTURES_CHANNELS.changed, raw)
      }
    }
  })
}
