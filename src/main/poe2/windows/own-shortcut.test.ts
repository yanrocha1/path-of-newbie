import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_PANEL } from '../../../shared/poe2/windows/panel'
import { readSavedPanel } from '../../../shared/poe2/windows/panel-saved'
import { DEFAULT_WHOLE } from '../../../shared/poe2/windows/whole'

const GAME = 40
const BROWSER = 7

const windows = vi.hoisted(() => ({
  front: 0,
  /** Who has each key. */
  keys: new Map<string, 'app' | 'other'>(),
  saved: { panel: {}, whole: {} }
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
const keysChanged = vi.fn()
const panelWorks = vi.fn()
let isWholeOpen = false
const sync = (): void =>
  own.syncShortcuts({
    panel: () => {},
    whole: () => {},
    isWholeOpen: () => isWholeOpen,
    keysChanged,
    panelWorks
  })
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
  windows.saved = { panel: DEFAULT_PANEL, whole: DEFAULT_WHOLE }
  isWholeOpen = false
  own.setChoosingShortcut(false)
  keysChanged.mockClear()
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
  expect(windows.keys.get('F8')).toBe('app')
  await comes(BROWSER)
  expect(windows.keys.size).toBe(0)
  await comes(GAME)
  windows.saved = { ...windows.saved, panel: { ...DEFAULT_PANEL, on: false } }
  sync()
  expect([...windows.keys.keys()]).toEqual(['F9'])
  await comes(BROWSER)
  expect(windows.keys.size).toBe(0)
  await comes(GAME)
  expect([...windows.keys.keys()]).toEqual(['F9'])
})

it('tells when the keys of the panel work: never outside the game, nor with them taken', async () => {
  panelWorks.mockClear()
  sync()
  windows.keys.set('F8', 'other')
  await comes(GAME)
  expect(panelWorks).not.toHaveBeenCalled()
  await comes(BROWSER)
  windows.keys.clear()
  expect(panelWorks).not.toHaveBeenCalled()
  await comes(GAME)
  expect(panelWorks).toHaveBeenCalledOnce()
})

it('leaves F6 to everybody once the old panel is gone, and keeps the keys somebody had chosen', async () => {
  const after = async (shortcut: string): Promise<string[]> => {
    const old = { panel: { on: true, shortcut, corner: 'left-top' } }
    const { panel } = readSavedPanel(old, () => ({ x: 0, y: 0, width: 1920 }))
    windows.saved = { ...windows.saved, panel }
    sync()
    await comes(GAME)
    return [...windows.keys.keys()].toSorted()
  }
  expect(await after('F6')).toEqual(['F8', 'F9'])
  expect(await after('Alt+J')).toEqual(['Alt+J', 'F9'])
})

it('knows outside the game that another program has the keys, and tries again at each entry', async () => {
  windows.keys.set('F8', 'other')
  sync()
  expect(own.whoHasKeys().panelKeyTaken).toBe(true)
  await comes(GAME)
  await comes(BROWSER)
  expect(own.whoHasKeys().panelKeyTaken).toBe(true)
  windows.keys.clear()
  await comes(GAME)
  expect(own.whoHasKeys().panelKeyTaken).toBe(false)
  expect(windows.keys.get('F8')).toBe('app')
  expect(keysChanged).toHaveBeenCalledTimes(1)
  await comes(BROWSER)
  expect(windows.keys.size).toBe(0)
})

it('holds no keys while new ones are chosen', async () => {
  sync()
  await comes(GAME)
  own.setChoosingShortcut(true)
  sync()
  expect(windows.keys.size).toBe(0)
})

it('has the keys of the whole search only in the game, and while its own window is open', async () => {
  sync()
  expect(windows.keys.size).toBe(0)
  await comes(GAME)
  expect(windows.keys.get('F9')).toBe('app')
  // Its window has the front now: the same keys close it, and the panel's are given back.
  isWholeOpen = true
  sync()
  await comes(BROWSER)
  sync()
  expect([...windows.keys.keys()]).toEqual(['F9'])
  isWholeOpen = false
  sync()
  expect(windows.keys.size).toBe(0)
})

it('says who has the keys the whole search wants', async () => {
  windows.saved = { ...windows.saved, whole: { ...DEFAULT_WHOLE, shortcut: 'F8' } }
  sync()
  expect(own.whoHasKeys().wholeKeyOf).toBe('panel')
  windows.saved = { ...windows.saved, whole: DEFAULT_WHOLE }
  windows.keys.set('F9', 'other')
  sync()
  expect(own.whoHasKeys()).toMatchObject({ wholeKeyOf: 'other', panelKeyTaken: false })
})
