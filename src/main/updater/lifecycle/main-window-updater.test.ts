import { EventEmitter } from 'node:events'
import { tmpdir } from 'node:os'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrowserWindow } from 'electron'
import { createDetachedNativeSettingsProjection } from '../../core-desktop/native-settings-projection'

const loadUpdaterService = vi.fn<() => Promise<unknown>>(() => new Promise<never>(() => {}))
const electronApp = Object.assign(new EventEmitter(), { getVersion: () => '1.0.0' })

vi.mock('electron', () => ({ app: electronApp }))
vi.mock('../../ipc/ui', () => ({ getTrustedUIRendererWindow: () => null }))
vi.mock('../../startup/diagnostics/startup-diagnostics', () => ({ logStartupMilestone: vi.fn() }))
vi.mock('../../orca-profiles/cloud-auth/active-team-capabilities', () => ({}))
vi.mock('../../orca-profiles/profile-storage-paths', () => ({}))
vi.mock('../updater-service-slot', () => ({ loadUpdaterService }))
vi.mock('./electron-updater-proxy-session', () => ({
  applyProxyToElectronUpdaterSession: async () => {}
}))
vi.mock('../releases/updater-emergency-policy', () => ({
  getEmergencyUpdateFloor: () => null,
  watchEmergencyUpdateFloor: () => () => {}
}))
vi.mock('../releases/updater-release-policy', () => ({ applyEmergencyUpdateFloor: () => null }))

describe('scheduleMainWindowAutoUpdaterSetup', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers()
    loadUpdaterService.mockReset()
    electronApp.removeAllListeners()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  async function scheduleForShownWindow(): Promise<EventEmitter> {
    const { scheduleMainWindowAutoUpdaterSetup } = await import('./main-window-updater')
    const window = Object.assign(new EventEmitter(), { isDestroyed: () => false })
    scheduleMainWindowAutoUpdaterSetup(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: scheduling reads only once() and isDestroyed()
      window as unknown as BrowserWindow,
      createDetachedNativeSettingsProjection(tmpdir())
    )
    window.emit('ready-to-show')
    return window
  }

  it('never starts updater setup after first paint while auto-update is disabled', async () => {
    // poe2: auto-update is permanently disabled in this fork.
    await scheduleForShownWindow()

    await vi.advanceTimersByTimeAsync(20_000)
    expect(loadUpdaterService).not.toHaveBeenCalled()
  })

  it('stays disabled after a quit another handler canceled', async () => {
    // poe2: auto-update stays disabled regardless of quit cancellation.
    await scheduleForShownWindow()
    // A canceled quit emits before-quit but never will-quit.
    electronApp.emit('before-quit', { defaultPrevented: true })

    await vi.advanceTimersByTimeAsync(20_000)
    expect(loadUpdaterService).not.toHaveBeenCalled()
  })

  it('never sets up once the quit is final', async () => {
    await scheduleForShownWindow()
    electronApp.emit('before-quit', { defaultPrevented: false })
    electronApp.emit('will-quit', { defaultPrevented: false })

    await vi.advanceTimersByTimeAsync(20_000)
    expect(loadUpdaterService).not.toHaveBeenCalled()
  })

  it('keeps ensureAutoUpdaterConfigured as a no-op without loading the updater service', async () => {
    // poe2: menu checks never load electron-updater because auto-update is disabled in this fork.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await scheduleForShownWindow()
    await vi.advanceTimersByTimeAsync(3_000)

    const { ensureAutoUpdaterConfigured } = await import('./main-window-updater')
    await ensureAutoUpdaterConfigured()
    expect(loadUpdaterService).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })
})
