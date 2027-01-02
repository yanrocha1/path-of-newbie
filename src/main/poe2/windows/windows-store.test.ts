import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type * as WindowsStore from './windows-store'

const at = vi.hoisted(() => ({ folder: '' }))
vi.mock('electron', () => ({
  app: { getPath: () => at.folder },
  screen: { getDisplayMatching: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }) }
}))
const FILE = 'poe2-windows.json'
const COPY = '20270101-101010-000-from-0.16.1'
const open = async (): Promise<typeof WindowsStore> => {
  vi.resetModules()
  const store = await import('./windows-store')
  await store.loadSavedWindows()
  return store
}
const onDisk = (): { isPanelKeyNew?: boolean } =>
  JSON.parse(readFileSync(path.join(at.folder, FILE), 'utf8'))

beforeEach(() => void (at.folder = mkdtempSync(path.join(os.tmpdir(), 'poe2-windows-'))))
afterEach(() => rmSync(at.folder, { recursive: true, force: true }))

it('0.16 had the panel on F6: the new key is told once, also in the next opening', async () => {
  const old = { panel: { on: true, shortcut: 'F6', corner: 'left-top' }, language: 'en' }
  writeFileSync(path.join(at.folder, FILE), JSON.stringify(old))
  expect((await open()).savedWindows()).toMatchObject({
    panel: { shortcut: 'F8' },
    isPanelKeyNew: true,
    language: 'en'
  })
  await vi.waitFor(() => expect(onDisk().isPanelKeyNew).toBe(true))
  const store = await open()
  expect(store.savedWindows().isPanelKeyNew).toBe(true)
  store.saveWindows({ isPanelKeyNew: false })
  await vi.waitFor(() => expect(onDisk().isPanelKeyNew).toBe(false))
  expect((await open()).savedWindows().isPanelKeyNew).toBe(false)
})

it('without a file, only the copy made by an update tells who had F6 from who is new', async () => {
  expect((await open()).savedWindows().isPanelKeyNew).toBe(false)
  await vi.waitFor(() => expect(onDisk().isPanelKeyNew).toBe(false))
  rmSync(path.join(at.folder, FILE))
  mkdirSync(path.join(at.folder, 'poe2-safe', 'copies', COPY), { recursive: true })
  expect((await open()).savedWindows().isPanelKeyNew).toBe(true)
  await vi.waitFor(() => expect(onDisk().isPanelKeyNew).toBe(true))
})
