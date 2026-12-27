// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { resetSettings } from './app-size'

vi.mock('./storage-copy', () => ({
  keepStorageCopy: async () => {},
  readStorageCopy: async () => null,
  dropStorageCopy: async () => {}
}))

it('brings back the size of the app, keeps the language and ends what had the profile', async () => {
  const ui = { set: vi.fn(async () => {}), setZoomLevel: vi.fn(), syncWindowChrome: vi.fn() }
  const eraseCopies = vi.fn(async () => true)
  const setNewChatMode = vi.fn(async () => {})
  vi.stubGlobal('api', {
    ui,
    poe2AiAccess: { setNewChatMode },
    app: { getFloatingTerminalCwd: async () => 'C:/data' },
    fs: {
      readFile: async () => {
        throw new Error('ENOENT')
      },
      writeFile: async () => {}
    },
    poe2Atlas: {
      readPoints: async () => ({ text: null, hasDamaged: false }),
      keepPoints: async () => {}
    },
    poe2Forget: { eraseCopies }
  })
  updatePreferences({ language: 'en', nickname: 'Someone', textSize: 'large', forgets: 1 })
  expect(await resetSettings()).toBe(true)
  expect(eraseCopies).toHaveBeenCalledOnce()
  // New conversations ask before anything again.
  expect(setNewChatMode).toHaveBeenCalledExactlyOnceWith('ask')
  expect(ui.setZoomLevel).toHaveBeenCalledExactlyOnceWith(0)
  // Saved too, or the next start would bring the old size back.
  expect(ui.set).toHaveBeenCalledExactlyOnceWith({ uiZoomLevel: 0 })
  expect(usePoe2Preferences.getState()).toMatchObject({
    language: 'en',
    nickname: '',
    forgets: 2,
    textSize: 'normal'
  })
})
