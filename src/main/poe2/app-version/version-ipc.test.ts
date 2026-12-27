import path from 'node:path'
import { beforeEach, expect, it, vi } from 'vitest'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { POE2_VERSION_CHANNELS } from '../../../shared/poe2/app-version'
import type { UpdateDesk } from './update-desk'
import { registerPoe2Version } from './version-ipc'

type Handler = (event: { isTrusted: boolean }, ...args: unknown[]) => unknown

const { app, desk, handlers, step } = vi.hoisted(() => ({
  app: { isPackaged: false, getPath: () => 'roaming' },
  desk: { updates: null as unknown },
  handlers: new Map<string, Handler>(),
  step: vi.fn(() => 'done')
}))

vi.mock('electron', () => ({
  app,
  BrowserWindow: {},
  dialog: {},
  ipcMain: { handle: (channel: string, handler: Handler) => handlers.set(channel, handler) }
}))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: (event: { isTrusted: boolean }) => event.isTrusted,
  sendToTrustedUIRenderer: vi.fn()
}))
vi.mock('../sign-in/open-in-browser', () => ({ openInBrowser: vi.fn() }))
vi.mock('./closing-app', () => ({ closingApp: () => ({}) }))
vi.mock('./version-desk', () => ({
  createVersionDesk: ({ updates }: { updates: unknown }) => {
    desk.updates = updates
    return { start: vi.fn(), step }
  }
}))

const press = (raw: unknown, isTrusted = true): unknown =>
  handlers.get(POE2_VERSION_CHANNELS.step)!({ isTrusted }, raw)

beforeEach(() => {
  app.isPackaged = false
  step.mockClear()
  handlers.clear()
  registerPoe2Version(() => 'nowhere')
})

it('takes the three presses, and nothing the window could add to them', () => {
  for (const known of ['get', 'cancel', 'install']) {
    expect(press(known)).toBe('done')
    expect(step).toHaveBeenLastCalledWith(known)
  }
  step.mockClear()
  const link = 'https://github.com/a/b/releases/download/v9/x.exe'
  for (const other of [
    undefined,
    null,
    '',
    'GET',
    'open',
    link,
    'C:\\x.exe',
    ['get'],
    { get: 1 }
  ]) {
    expect(() => press(other)).toThrow('invalid step')
  }
  expect(step).not.toHaveBeenCalled()
})

it('answers only the app window', () => {
  expect(() => press('install', false)).toThrow('only the app window')
  expect(step).not.toHaveBeenCalled()
})

it('offers the update only where the installer opens the same data again', () => {
  const release = { version: '9.9.9', link: '', file: { sha256: '', size: 1 } }
  const canGet = (folder: string): boolean => {
    registerPoe2Version(() => folder)
    return (desk.updates as UpdateDesk).canGet(release)
  }
  app.isPackaged = true
  const usual = path.join('roaming', POE2_APP_IDENTITY.userDataDirName)
  expect(canGet(usual)).toBe(true)
  expect(canGet(path.resolve(usual) + path.sep)).toBe(true)
  // The shortcut that opens the app as somebody new, with `--user-data-dir`.
  expect(canGet(path.join('test-player', '1', 'data'))).toBe(false)
  expect(canGet(path.join(usual, 'data'))).toBe(false)
})

it.runIf(process.platform === 'win32')('knows its folder however its letters are written', () => {
  app.isPackaged = true
  registerPoe2Version(() => path.join('ROAMING', POE2_APP_IDENTITY.userDataDirName.toUpperCase()))
  expect((desk.updates as UpdateDesk).canGet({} as never)).toBe(true)
})
