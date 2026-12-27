import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AutomaticUpdateMode } from '../../../shared/updater/automatic-update-mode'
import type { TeamUpdatePolicy } from '../releases/updater-release-policy'
import type * as NudgeCampaign from '../nudges/nudge-campaign'
import type * as PrereleaseFeed from '../releases/updater-prerelease-feed'
import { UpdaterSetup } from './updater-setup'

const { autoUpdater, nativeUpdater, fetchNudge, fetchNewerReleaseTagsWithReadiness } =
  await vi.hoisted(async () => {
    const { EventEmitter } = await import('node:events')
    return {
      autoUpdater: Object.assign(new EventEmitter(), {
        setFeedURL: vi.fn(),
        checkForUpdates: vi.fn<() => Promise<unknown>>(async () => undefined),
        downloadUpdate: vi.fn(async () => []),
        quitAndInstall: vi.fn()
      }),
      nativeUpdater: new EventEmitter(),
      fetchNudge: vi.fn<() => Promise<{ id: string; minVersion?: string } | null>>(async () => ({
        id: 'campaign-1',
        minVersion: '1.0.0'
      })),
      fetchNewerReleaseTagsWithReadiness: vi.fn<() => Promise<{ state: 'ready'; tags: string[] }>>(
        async () => ({ state: 'ready', tags: ['v1.1.0'] })
      )
    }
  })

vi.mock('electron', () => ({
  app: Object.assign(new EventEmitter(), { isPackaged: true, getVersion: () => '1.0.0' }),
  autoUpdater: nativeUpdater,
  powerMonitor: new EventEmitter()
}))
vi.mock('../electron-updater-loader', () => ({ loadElectronAutoUpdater: () => autoUpdater }))
vi.mock('../mac-install/macos-shipit-scheduling', () => ({ configureMacShipItScheduling: vi.fn() }))
vi.mock('../linux-package/linux-update-package-type', () => ({
  getLinuxPackageType: () => 'non-root',
  getLinuxRootPackageType: () => null,
  isExternallyManagedLinuxInstall: () => false
}))
vi.mock('../nudges/nudge-campaign', async (original) => ({
  ...(await original<typeof NudgeCampaign>()),
  fetchNudge
}))
vi.mock('../releases/updater-prerelease-feed', async (original) => ({
  ...(await original<typeof PrereleaseFeed>()),
  fetchNewerReleaseTagsWithReadiness
}))
vi.mock('../releases/updater-changelog', () => ({ fetchChangelog: async () => null }))
vi.mock('../updater-lifecycle-diagnostics', () => ({ recordUpdaterLifecycle: vi.fn() }))

describe('updater off/team-disable cancellation and rollout-flags polling', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    autoUpdater.removeAllListeners()
    nativeUpdater.removeAllListeners()
    autoUpdater.checkForUpdates.mockClear()
    fetchNudge.mockClear()
    fetchNewerReleaseTagsWithReadiness.mockReset().mockResolvedValue({
      state: 'ready',
      tags: ['v1.1.0']
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('never launches preflight or updater checks when automatic updates are requested', async () => {
    // poe2: auto-update is permanently disabled in this fork, so checkForUpdates is a no-op.
    let mode: AutomaticUpdateMode = 'notify'
    const updater = new UpdaterSetup()
    updater.setupAutoUpdater(null, {
      getAutomaticUpdateMode: () => mode,
      getLastUpdateCheckAt: Date.now
    })

    updater.checkForUpdates()
    mode = 'off'
    updater.applyAutomaticUpdatesSetting()
    await vi.advanceTimersByTimeAsync(0)

    expect(fetchNewerReleaseTagsWithReadiness).not.toHaveBeenCalled()
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled()
  })

  it('never launches preflight or updater checks when team policy is wired', async () => {
    // poe2: auto-update is permanently disabled in this fork.
    let policy: TeamUpdatePolicy | undefined
    let onPolicyChanged: (() => void) | undefined
    const updater = new UpdaterSetup()
    updater.setupAutoUpdater(null, {
      getAutomaticUpdateMode: () => 'notify',
      getTeamUpdatePolicy: () => policy,
      onTeamUpdatePolicyChanged: (listener) => {
        onPolicyChanged = listener
      },
      getLastUpdateCheckAt: Date.now
    })

    updater.checkForUpdates()
    policy = { orgIds: ['org-1'], disableUpdates: true }
    onPolicyChanged?.()
    await vi.advanceTimersByTimeAsync(0)

    expect(fetchNewerReleaseTagsWithReadiness).not.toHaveBeenCalled()
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled()
  })

  it('does not poll nudge.json or launch checks while auto-update is disabled', async () => {
    // poe2: nudge.json rollout polling is disabled along with Orca auto-updates.
    const updater = new UpdaterSetup()
    updater.setupAutoUpdater(null, {
      getAutomaticUpdateMode: () => 'off',
      getLastUpdateCheckAt: Date.now
    })

    await vi.advanceTimersByTimeAsync(0)
    expect(fetchNudge).not.toHaveBeenCalled()
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
    expect(fetchNudge).not.toHaveBeenCalled()
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled()
  })
})
