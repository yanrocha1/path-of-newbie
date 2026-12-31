import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_PANEL } from '../../../shared/poe2/windows/panel'
import { DEFAULT_MINI } from '../../../shared/poe2/windows/windows-state'

const GAME = 40
const BROWSER = 7

const windows = vi.hoisted(() => ({
  front: 0,
  /** Who has each key. */
  keys: new Map<string, 'app' | 'other'>(),
  saved: { mini: {}, panel: {} }
}))
vi.mock('electron', () => ({
  globalShortcut: {
    register: (keys: string) => !windows.keys.has(keys) && Boolean(windows.keys.set(keys, 'app')),
    unregister: (keys: string) => void windows.keys.delete(keys)
  }
}))
vi.mock('./windows-in-front', () => ({ programInFront: () => windows.front }))
vi.mock('../../windows/windows-process-table', () => ({
  readWindowsProcessIdentityTableFresh: async () => [
    { pid: GAME, name: 'PathOfExileSteam.exe' },
    { pid: BROWSER, name: 'browser.exe' }
  ]
}))
vi.mock('./windows-store', () => ({ savedWindows: () => windows.saved }))

const own = await import('./own-shortcut')
const panelKeyChanged = vi.fn()
const sync = (): void => own.syncShortcuts({ mini: () => {}, panel: () => {}, panelKeyChanged })
/** Longer than the panel's look, and the list of programs is read. */
const comes = async (program: number): Promise<void> => {
  windows.front = program
  await vi.advanceTimersByTimeAsync(600)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')
  windows.front = BROWSER
  windows.keys.clear()
  windows.saved = { mini: DEFAULT_MINI, panel: DEFAULT_PANEL }
  own.setChoosingShortcut(false)
  panelKeyChanged.mockClear()
})
afterEach(() => {
  own.releaseShortcuts()
  expect(vi.getTimerCount()).toBe(0)
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('has the keys of the panel only while the game is in front', async () => {
  sync()
  expect(windows.keys.size).toBe(0)
  await comes(BROWSER)
  expect(windows.keys.size).toBe(0)
  await comes(GAME)
  expect(windows.keys.get('F6')).toBe('app')
  await comes(BROWSER)
  expect(windows.keys.size).toBe(0)
  await comes(GAME)
  windows.saved = { ...windows.saved, panel: { ...DEFAULT_PANEL, on: false } }
  sync()
  expect(windows.keys.size).toBe(0)
  await comes(BROWSER)
  await comes(GAME)
  expect(windows.keys.size).toBe(0)
})

it('knows outside the game that another program has the keys, and tries again at each entry', async () => {
  windows.keys.set('F6', 'other')
  sync()
  expect(own.panelKeyOf()).toBe('other')
  await comes(GAME)
  await comes(BROWSER)
  expect(own.panelKeyOf()).toBe('other')
  windows.keys.clear()
  await comes(GAME)
  expect(own.panelKeyOf()).toBeNull()
  expect(windows.keys.get('F6')).toBe('app')
  expect(panelKeyChanged).toHaveBeenCalledTimes(1)
  await comes(BROWSER)
  expect(windows.keys.size).toBe(0)
})

it('leaves the keys to the small window when both want them, in the game or out of it', async () => {
  windows.saved = { mini: { ...DEFAULT_MINI, on: true, shortcut: 'F6' }, panel: DEFAULT_PANEL }
  sync()
  expect(own.panelKeyOf()).toBe('mini')
  await comes(GAME)
  await comes(BROWSER)
  expect(windows.keys.get('F6')).toBe('app')
  expect(own.shortcutWorks()).toBe(true)
})

it('gives the small window the keys the panel had, and holds none while new ones are chosen', async () => {
  sync()
  await comes(GAME)
  windows.saved = { mini: { ...DEFAULT_MINI, on: true, shortcut: 'F6' }, panel: DEFAULT_PANEL }
  sync()
  expect(own.shortcutWorks()).toBe(true)
  own.setChoosingShortcut(true)
  sync()
  expect(windows.keys.size).toBe(0)
})
