import { existsSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { app, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { POE2_COUNT_CHANNELS } from '../../../shared/poe2/count'
import { isTrustedUIRendererMainFrame, sendToTrustedUIRenderer } from '../../ipc/ui'
import { createCountDesk } from './count-desk'
import { readCountMemory, saveCountMemory } from './count-memory'
import { countAddressOf, sendPing } from './count-send'

function onlyApp(event: IpcMainInvokeEvent): void {
  if (!isTrustedUIRendererMainFrame(event)) {
    throw new Error('Blocked by Path of Newbie: only the app window may do this')
  }
}

/** Nothing here waits for the network, and the app never waits for this. */
export function registerPoe2Count(folder: () => string): void {
  const usual = join(app.getPath('appData'), POE2_APP_IDENTITY.userDataDirName)
  const address = countAddressOf({
    isPackaged: app.isPackaged,
    isTestCopy: POE2_APP_IDENTITY.testCopy === true,
    // The installer names it by the program file, and not by the name people see.
    isInstalled: existsSync(
      join(dirname(app.getPath('exe')), `Uninstall ${POE2_APP_IDENTITY.executableName}.exe`)
    ),
    hasUsualData: relative(usual, folder()) === '',
    isDriven: app.commandLine.hasSwitch('remote-debugging-port'),
    env: process.env
  })
  const desk = createCountDesk({
    version: POE2_APP_IDENTITY.version,
    send: address === null ? null : (ping, signal) => sendPing(address, ping, signal),
    remember: () => readCountMemory(folder()),
    save: (memory) => saveCountMemory(folder(), memory),
    changed: (state) => sendToTrustedUIRenderer(POE2_COUNT_CHANNELS.changed, state)
  })
  app.once('will-quit', () => desk.stop())

  ipcMain.handle(POE2_COUNT_CHANNELS.get, (event) => {
    onlyApp(event)
    return desk.get()
  })
  ipcMain.handle(POE2_COUNT_CHANNELS.setOn, (event, raw: unknown) => {
    onlyApp(event)
    if (typeof raw !== 'boolean') {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    return desk.setOn(raw)
  })
  ipcMain.handle(POE2_COUNT_CHANNELS.shown, (event) => {
    onlyApp(event)
    return desk.shown()
  })
  ipcMain.handle(POE2_COUNT_CHANNELS.close, (event) => {
    onlyApp(event)
    return desk.close()
  })
}
