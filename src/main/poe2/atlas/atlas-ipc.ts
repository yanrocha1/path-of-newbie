import { app, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { POE2_ATLAS_CHANNELS } from '../../../shared/poe2/atlas/atlas-ipc'
import { readAtlasPointsText } from '../../../shared/poe2/atlas/atlas-points-text'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import { takeTurn } from '../access/once-per-request'
import { atlasWordsOf } from '../atlas-tools/asked-words'
import { askWindow } from '../atlas-tools/ask-window'
import { setAtlasTools } from '../atlas-tools/atlas-tools-door'
import { asData } from '../game-files/file-tools'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { readAtlas } from './bundled-atlas'
import { AtlasPointsFile } from './atlas-points-file'

function onlyApp(event: IpcMainInvokeEvent): void {
  if (!isOrcaAppWindowRenderer(event.sender)) {
    throw new Error('Unauthorized renderer for PoE 2 Atlas IPC')
  }
}

/** The screen cannot say which file to read or write: only what its points are now. */
export function registerPoe2AtlasHandlers(): void {
  const points = new AtlasPointsFile(app.getPath('userData'))
  const tools = askWindow({
    send: (asked) => sendToTrustedUIRenderer(POE2_ATLAS_CHANNELS.asked, asked),
    takeTurn: (sessionId) => takeTurn(sessionId, 'route'),
    wordsOf: atlasWordsOf,
    asData
  })
  setAtlasTools(tools.run)
  ipcMain.handle(POE2_ATLAS_CHANNELS.answered, (event, id: unknown, answer: unknown) => {
    onlyApp(event)
    tools.answered(id, answer)
  })
  ipcMain.handle(POE2_ATLAS_CHANNELS.getData, (event) => {
    onlyApp(event)
    return readAtlas(app.getPath('userData'))
  })
  ipcMain.handle(POE2_ATLAS_CHANNELS.readPoints, (event) => {
    onlyApp(event)
    return points.read()
  })
  ipcMain.handle(POE2_ATLAS_CHANNELS.keepPoints, (event, text: unknown, forgetting: unknown) => {
    onlyApp(event)
    return points.keep(readAtlasPointsText(text), forgetting === true)
  })
}
