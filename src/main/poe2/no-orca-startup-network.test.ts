import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as realDelay } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { setMainHttpClient } from '../network/http-client'

const FORBIDDEN_ORCA_HOSTS = /(?:^|\.)(?:orca\.dev|onorca\.dev|posthog\.com)$|stablyai/i

const electronMock = vi.hoisted(() => ({
  userDataPath: '',
  isPackaged: true,
  app: {
    get isPackaged() {
      return electronMock.isPackaged
    },
    getPath: () => electronMock.userDataPath,
    getAppPath: () => electronMock.userDataPath,
    getVersion: () => '1.4.309',
    on: () => {},
    once: () => {}
  },
  BrowserWindow: {
    getAllWindows: () => []
  },
  net: {
    isOnline: () => true
  },
  protocol: {
    handle: () => {}
  },
  powerMonitor: {
    on: () => {}
  },
  handlers: new Map<string, (event: unknown, input?: unknown) => Promise<unknown>>()
}))

const marketplaceSeedSpy = vi.hoisted(() => ({
  seedOfficialSource: vi.fn(async () => {}),
  seedCommunitySource: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {})
}))

vi.mock('electron', () => ({
  app: electronMock.app,
  BrowserWindow: electronMock.BrowserWindow,
  net: electronMock.net,
  protocol: electronMock.protocol,
  powerMonitor: electronMock.powerMonitor,
  dialog: {},
  shell: {},
  ipcMain: {
    handle: (channel: string, handler: never) => electronMock.handlers.set(channel, handler)
  }
}))

vi.mock('./live/game-open', () => ({ isGameOpen: async () => false }))

vi.mock('../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: () => true,
  sendToTrustedUIRenderer: () => {}
}))

vi.mock('../startup/plugin-startup/lazy-plugin-marketplace-services', () => ({
  createLazyPluginMarketplaceServicesLoader: () => async () => ({
    marketplace: marketplaceSeedSpy,
    installer: {}
  })
}))

import {
  readModelsNeedingCliUpdate,
  refreshModelRequirementsOnDemand
} from '../agent-cli-update/agent-cli-model-requirements'
import type { DesktopCore } from '../core-desktop/desktop-core'
import { POE2_VERSION_CHANNELS } from '../../shared/poe2/app-version'
import { getOrcaCloudAuthConfig } from '../orca-profiles/cloud-auth/profile-cloud-auth-config'
import type { Store } from '../persistence/loading-store/store'
import type { OrcaRuntimeRpcServer } from '../runtime/rpc/server/runtime-rpc'
import {
  connectMainProcessConnectorCloud,
  installMainProcessConnectorCloud
} from '../startup/cloud-startup/main-process-connector-startup'
import { startDesktopPushService } from '../startup/cloud-startup/main-process-push-startup'
import { startMainProcessRelayService } from '../startup/cloud-startup/main-process-relay-startup'
import { mainProcessState } from '../startup/main-process-state'
import { registerPoe2Version } from './app-version/version-ipc'
import { initializeMainProcessPlugins } from '../startup/plugin-startup/main-process-plugins'
import { startWslHostsPolicyLiveUpdates } from '../wsl/host-lifecycle/wsl-hosts-policy-live-update'

let tempRoot: string
const attemptedUrls: string[] = []

function recordAttempt(url: string): Promise<Response> {
  attemptedUrls.push(url)
  return Promise.reject(new Error(`Unexpected startup network request: ${url}`))
}

beforeEach(async () => {
  attemptedUrls.length = 0
  marketplaceSeedSpy.seedOfficialSource.mockClear()
  marketplaceSeedSpy.seedCommunitySource.mockClear()
  marketplaceSeedSpy.refreshAll.mockClear()
  tempRoot = await mkdtemp(path.join(tmpdir(), 'poe2-no-orca-net-'))
  electronMock.userDataPath = tempRoot
  electronMock.isPackaged = true
  setAppEnvironment({
    getPath: () => tempRoot,
    getAppPath: () => tempRoot,
    getVersion: () => '1.4.309',
    isPackaged: () => true,
    onWillQuit: () => {},
    exit: () => {},
    getAppMetrics: () => []
  })
  setMainHttpClient({
    fetch: (url) => recordAttempt(url),
    proxySession: () => null
  })
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => recordAttempt(String(input)))
})

afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  Reflect.deleteProperty(process, 'resourcesPath')
  setMainHttpClient(null)
  await rm(tempRoot, { recursive: true, force: true })
})

describe('startup network isolation from Orca servers', () => {
  it('uses the bundled agent-cli model requirements list without contacting GitHub', async () => {
    const refreshed = await refreshModelRequirementsOnDemand()
    expect(refreshed.list.models.length).toBeGreaterThan(0)
    await readModelsNeedingCliUpdate('claude', '0.0.1', '9.9.9')
    expect(attemptedUrls).toEqual([])
  })

  it('never downloads the remote WSL hosts policy from stablyai/orca', async () => {
    startWslHostsPolicyLiveUpdates()
    await Promise.resolve()
    expect(attemptedUrls).toEqual([])
  })

  it('keeps Orca Cloud login, relay, connector and push disabled at startup', async () => {
    expect(getOrcaCloudAuthConfig({}, true, false).configured).toBe(false)
    const runtimeRpc = {} as OrcaRuntimeRpcServer
    const previousRelay = mainProcessState.core.relayHost
    const previousPush = mainProcessState.core.desktopPushService
    mainProcessState.core.relayHost = null
    mainProcessState.core.desktopPushService = null
    try {
      startMainProcessRelayService(runtimeRpc)
      installMainProcessConnectorCloud(false)
      connectMainProcessConnectorCloud()
      startDesktopPushService(runtimeRpc)
      await Promise.resolve()
      expect(mainProcessState.core.relayHost).toBeNull()
      expect(mainProcessState.core.desktopPushService).toBeNull()
      expect(attemptedUrls).toEqual([])
    } finally {
      mainProcessState.core.relayHost = previousRelay
      mainProcessState.core.desktopPushService = previousPush
    }
  })

  it('asks one address by itself, the public file of versions, once a day and only if wanted', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const VERSIONS =
      'https://gist.githubusercontent.com/yanrocha1/e74b3f07fe250edd207e9805a1d0e85d/raw/path-of-newbie.json'
    const day = 24 * 60 * 60_000
    /** What was asked is kept on the real disk, so real time has to pass too. */
    const pass = async (ms: number, asked: number): Promise<void> => {
      await vi.advanceTimersByTimeAsync(ms)
      for (let turn = 0; turn < 200 && attemptedUrls.length < asked; turn += 1) {
        await realDelay(50)
      }
      await realDelay(200)
      expect(attemptedUrls).toEqual(Array.from({ length: asked }, () => VERSIONS))
    }
    registerPoe2Version(() => tempRoot)
    const call = (channel: string, input?: unknown): Promise<unknown> =>
      electronMock.handlers.get(channel)!({}, input)
    await call(POE2_VERSION_CHANNELS.get)
    await pass(30_000, 0)
    await pass(60_000, 1)
    await pass(day / 2, 1)
    await pass(day / 2, 2)
    await call(POE2_VERSION_CHANNELS.setOn, false)
    await pass(3 * day, 2)
  })

  it('never fetches plugin kill-list, stats, official/community marketplaces or plugin auto-updates', async () => {
    // A packaged app reads its bundled plugins from here; plain Node has no such path.
    Object.assign(process, { resourcesPath: electronMock.userDataPath })
    vi.useFakeTimers()
    const settings = {
      pluginSystemEnabled: true,
      pluginUpdatePolicy: 'auto',
      disabledPlugins: [],
      pluginConsents: {},
      devPluginPaths: []
    }
    const store = {
      getSettings: () => settings,
      getUI: () => ({}),
      onUIChanged: () => () => {},
      onSettingsChanged: () => () => {},
      onWorkspaceSessionWritten: () => () => {},
      onStateWritten: () => () => {}
    } as unknown as Store
    const core = {
      keybindings: {
        getOverrides: () => ({}),
        committedFloatingWorkspaceShortcutsActive: () => false
      },
      runtime: {
        setPluginRpcHandlers: () => {},
        onWorktreeLifecycle: () => () => {},
        listAutomationsForScope: () => ({ automations: [] })
      }
    } as unknown as DesktopCore

    await initializeMainProcessPlugins(core, store)
    await core.pluginInstallStatsService?.getInstallCounts()
    await vi.advanceTimersByTimeAsync(70_000)

    expect(marketplaceSeedSpy.seedOfficialSource).not.toHaveBeenCalled()
    expect(marketplaceSeedSpy.seedCommunitySource).not.toHaveBeenCalled()
    expect(marketplaceSeedSpy.refreshAll).not.toHaveBeenCalled()
    expect(attemptedUrls.filter((url) => FORBIDDEN_ORCA_HOSTS.test(url))).toEqual([])
    expect(attemptedUrls).toEqual([])
    core.pluginAutoUpdater?.dispose()
    core.stopTeamPluginPolicy?.()
    // Startup loads some plugin services late; let them land before the test's world is gone.
    vi.useRealTimers()
    await vi.dynamicImportSettled()
  })
})
