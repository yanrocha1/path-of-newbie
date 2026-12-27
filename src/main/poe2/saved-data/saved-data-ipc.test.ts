import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ipcMain } from 'electron'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { POE2_SAVED_DATA_CHANNELS } from '../../../shared/poe2/saved-data'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { readSafeState, saveSafeState, type Aside } from './safe-state'
import { registerPoe2SavedDataHandlers } from './saved-data-ipc'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))
vi.mock('../../ipc/renderer-requests/app-restart-request', () => ({
  isOrcaAppWindowRenderer: vi.fn()
}))

const COPY = '20261224-100000-000-from-0.4.0'
const aside = (file: string, more: Partial<Aside> = {}): Aside => ({
  file,
  kept: `aside/1/${file}`,
  isNewer: false,
  isBack: false,
  copy: COPY,
  isSeen: false,
  ...more
})
let folder: string
const restart = vi.fn(async () => {})
const call = async (channel: string, ...args: unknown[]): Promise<unknown> =>
  vi
    .mocked(ipcMain.handle)
    .mock.calls.find(([name]) => name === channel)?.[1]({ sender: {} } as never, ...args)

beforeEach(() => {
  folder = mkdtempSync(path.join(os.tmpdir(), 'poe2-saved-ipc-'))
  vi.mocked(ipcMain.handle).mockClear()
  vi.mocked(isOrcaAppWindowRenderer).mockReturnValue(true)
  restart.mockReset().mockResolvedValue(undefined)
  registerPoe2SavedDataHandlers(folder, restart)
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

it('tells each part once, and only what the person did not hear of', async () => {
  await saveSafeState(folder, {
    version: '0.4.1',
    goBack: [],
    aside: [
      aside('poe2-build.json', { copy: null }),
      aside('poe2-build-swaps.json'),
      aside('poe2-live.json', { isSeen: true }),
      aside('profiles/local-default/profile-state.db', { isBack: true, copy: null })
    ]
  })
  expect(await call(POE2_SAVED_DATA_CHANNELS.get)).toEqual([
    { part: 'build', copyFrom: '2026-12-24T10:00:00Z', isBack: false },
    { part: 'accounts', copyFrom: null, isBack: true }
  ])
  await call(POE2_SAVED_DATA_CHANNELS.leave)
  expect(await call(POE2_SAVED_DATA_CHANNELS.get)).toEqual([])
})

it('goes back only to what has a copy, and opens the app again', async () => {
  await saveSafeState(folder, {
    version: '0.4.1',
    goBack: [],
    aside: [aside('poe2-build.json', { copy: null }), aside('poe2-build-swaps.json')]
  })
  expect(await call(POE2_SAVED_DATA_CHANNELS.goBack)).toBe(true)
  expect(restart).toHaveBeenCalledOnce()
  expect((await readSafeState(folder)).goBack).toEqual([
    { file: 'poe2-build-swaps.json', copy: COPY }
  ])
})

it('does nothing later when the app could not close', async () => {
  await saveSafeState(folder, {
    version: '0.4.1',
    goBack: [],
    aside: [aside('poe2-build-swaps.json')]
  })
  restart.mockRejectedValue(new Error('no'))
  await expect(call(POE2_SAVED_DATA_CHANNELS.goBack)).rejects.toThrow('no')
  expect((await readSafeState(folder)).goBack).toEqual([])
})

it('refuses anything said to it, and any other page', async () => {
  for (const channel of Object.values(POE2_SAVED_DATA_CHANNELS)) {
    await expect(call(channel, '../../x')).rejects.toThrow('takes nothing')
  }
  vi.mocked(isOrcaAppWindowRenderer).mockReturnValue(false)
  for (const channel of Object.values(POE2_SAVED_DATA_CHANNELS)) {
    await expect(call(channel)).rejects.toThrow('Unauthorized')
  }
})
