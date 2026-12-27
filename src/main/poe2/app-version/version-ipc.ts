import { relative, join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { POE2_VERSION_CHANNELS, UPDATE_PRESSES } from '../../../shared/poe2/app-version'
import { isTrustedUIRendererMainFrame, sendToTrustedUIRenderer } from '../../ipc/ui'
import { isGameOpen } from '../live/game-open'
import { openInBrowser } from '../sign-in/open-in-browser'
import { closingApp } from './closing-app'
import { fetchInstaller } from './installer-fetch'
import { createInstallerOpener } from './installer-opener'
import { createInstallerShelf } from './installer-shelf'
import { createUpdateDesk } from './update-desk'
import { createVersionDesk } from './version-desk'
import { fetchVersionFile, installerFetch, versionFileAddress } from './version-fetch'
import { readVersionMemory, saveVersionMemory } from './version-memory'

function onlyApp(event: IpcMainInvokeEvent): void {
  if (!isTrustedUIRendererMainFrame(event)) {
    throw new Error('Blocked by Path of Newbie: only the app window may do this')
  }
}

async function chooseFile(event: IpcMainInvokeEvent): Promise<string | null> {
  const options: Electron.OpenDialogOptions = {
    defaultPath: app.getPath('downloads'),
    properties: ['openFile', 'dontAddToRecent']
  }
  const owner = BrowserWindow.fromWebContents(event.sender)
  const { canceled, filePaths } = owner
    ? await dialog.showOpenDialog(owner, options)
    : await dialog.showOpenDialog(options)
  return canceled ? null : (filePaths[0] ?? null)
}

/** The installer opens the app with the person's usual data. One opened with other data, to try it as
 *  somebody new, would come back as another app. */
const hasUsualData = (folder: string): boolean =>
  relative(join(app.getPath('appData'), POE2_APP_IDENTITY.userDataDirName), folder) === ''

/** The window never says an address nor a path: main has the one, and Windows' own picker the other. */
export function registerPoe2Version(folder: () => string): void {
  const isReal = app.isPackaged && POE2_APP_IDENTITY.testCopy !== true
  const address = versionFileAddress(isReal, process.env)
  const fetchFn =
    app.isPackaged && !hasUsualData(folder()) ? null : installerFetch(isReal, process.env)
  const shelf = createInstallerShelf(folder)
  const updates = createUpdateDesk({
    shelf,
    fetchInstaller:
      fetchFn &&
      ((release, path, signal, onBytes) =>
        fetchInstaller({ release, path, signal, onBytes, fetchFn })),
    isGameOpen: () => isGameOpen(null),
    open: createInstallerOpener(closingApp(shelf.leaveNote))
  })
  const desk = createVersionDesk({
    current: POE2_APP_IDENTITY.version,
    fetchFile: address === null ? null : (signal) => fetchVersionFile(address, signal),
    remember: () => readVersionMemory(folder()),
    save: (memory) => saveVersionMemory(folder(), memory),
    // Which of the two games it is does not matter here: none is to be disturbed.
    isGameOpen: () => isGameOpen(null),
    open: openInBrowser,
    updates,
    changed: (state) => sendToTrustedUIRenderer(POE2_VERSION_CHANNELS.changed, state)
  })
  desk.start()

  ipcMain.handle(POE2_VERSION_CHANNELS.get, (event) => {
    onlyApp(event)
    return desk.get()
  })
  ipcMain.handle(POE2_VERSION_CHANNELS.setOn, (event, raw: unknown) => {
    onlyApp(event)
    if (typeof raw !== 'boolean') {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    return desk.setOn(raw)
  })
  ipcMain.handle(POE2_VERSION_CHANNELS.askNow, (event) => {
    onlyApp(event)
    return desk.askNow()
  })
  ipcMain.handle(POE2_VERSION_CHANNELS.download, (event) => {
    onlyApp(event)
    return desk.download()
  })
  ipcMain.handle(POE2_VERSION_CHANNELS.checkFile, (event) => {
    onlyApp(event)
    return desk.checkFile(() => chooseFile(event))
  })
  ipcMain.handle(POE2_VERSION_CHANNELS.dismiss, (event) => {
    onlyApp(event)
    return desk.dismiss()
  })
  ipcMain.handle(POE2_VERSION_CHANNELS.step, (event, raw: unknown) => {
    onlyApp(event)
    const press = UPDATE_PRESSES.find((known) => known === raw)
    if (!press) {
      throw new Error('Blocked by Path of Newbie: invalid step')
    }
    return desk.step(press)
  })
}
