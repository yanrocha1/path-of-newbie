import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import { getDefaultSettings } from '../../shared/orca-profiles/constants'
import type { Store } from '../persistence/loading-store/store'

const fakeInstances: FakePostHog[] = []

class FakePostHog {
  optedOut = false
  optInCalls = 0
  optOutCalls = 0
  captured: unknown[] = []
  pendingOptIn: (() => void) | null = null
  deferNextOptIn = false

  constructor() {
    fakeInstances.push(this)
  }

  optOut(): Promise<void> {
    this.optOutCalls += 1
    this.optedOut = true
    return Promise.resolve()
  }

  optIn(): Promise<void> {
    this.optInCalls += 1
    if (this.deferNextOptIn) {
      this.deferNextOptIn = false
      return new Promise<void>((resolve) => {
        this.pendingOptIn = () => {
          this.optedOut = false
          this.pendingOptIn = null
          resolve()
        }
      })
    }
    this.optedOut = false
    return Promise.resolve()
  }

  capture(message: unknown): void {
    this.captured.push(message)
  }

  on(): () => void {
    return () => {}
  }

  flush(): Promise<void> {
    return Promise.resolve()
  }

  shutdown(): Promise<void> {
    return Promise.resolve()
  }
}

vi.mock('posthog-node', () => ({
  PostHog: FakePostHog
}))

vi.mock('../../shared/app-lifecycle/app-environment', () => ({
  getAppEnvironment: () => ({ getVersion: () => '1.5.0' }),
  hasAppEnvironment: () => true
}))

vi.mock('../network/http-client', () => ({
  getMainHttpClient: () => ({ fetch: vi.fn() })
}))

const TEAM_ROOT = '/tmp/orca-telemetry-team-policy-test'
const PROFILE = {
  id: 'profile-1',
  name: 'Work',
  avatar: { kind: 'initials' as const, initials: 'W', color: 'neutral' as const },
  kind: 'cloud-linked' as const,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  lastOpenedAt: 1_700_000_000_000,
  cloud: {
    userId: 'user-1',
    cloudProfileId: 'cp-1',
    email: 'alice@acme.com',
    activeOrgId: 'org-1',
    linkedAt: 1_700_000_000_000
  }
}

function makeTeamSession(disableTelemetry: boolean) {
  return {
    accessToken: 'test-access-token',
    refreshToken: 'test-refresh-token',
    expiresAt: 1_700_003_600_000,
    identity: {
      userId: 'user-1',
      cloudProfileId: 'cp-1'
    },
    organizations: [{ orgId: 'org-1', name: 'Acme', role: 'member' }],
    capabilities: {
      activeOrgId: 'org-1',
      orgName: 'Acme',
      orgSlug: 'acme',
      tier: 'enterprise' as const,
      flags: { team_settings: true },
      teamPolicy: { orgIds: ['org-1'], disableTelemetry },
      refreshedAt: 1_700_000_000_000
    }
  }
}

function makeStore(): Store {
  let settings: GlobalSettings = {
    ...getDefaultSettings('/home'),
    telemetry: {
      optedIn: true,
      installId: '11111111-1111-4111-8111-111111111111',
      existedBeforeTelemetryRelease: false
    }
  }
  const stub: Pick<Store, 'getSettings' | 'updateSettings'> = {
    getSettings: () => settings,
    updateSettings: (patch: Partial<GlobalSettings>) => {
      settings = { ...settings, ...patch }
      return settings
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: telemetry client tests only invoke getSettings and updateSettings on Store.
  return stub as unknown as Store
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('telemetry client live teamPolicy.disableTelemetry sync', () => {
  beforeEach(() => {
    vi.resetModules()
    fakeInstances.length = 0
    for (const envVar of [
      'DO_NOT_TRACK',
      'ORCA_TELEMETRY_DISABLED',
      'CI',
      'GITHUB_ACTIONS',
      'GITLAB_CI',
      'CIRCLECI',
      'TRAVIS',
      'BUILDKITE',
      'JENKINS_URL',
      'TEAMCITY_VERSION'
    ]) {
      vi.stubEnv(envVar, '')
    }
    vi.stubGlobal('ORCA_BUILD_IDENTITY', 'stable')
    vi.stubGlobal('ORCA_POSTHOG_WRITE_KEY', 'phc_test_write_key')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('never starts PostHog or enables telemetry even when a live cloud disableTelemetry veto is lifted', async () => {
    // poe2: telemetry is permanently disabled (TELEMETRY_ENABLED = false) in this fork.
    const { initializeActiveTeamProfile, observeActiveTeamSession } =
      await import('../orca-profiles/cloud-auth/active-team-capabilities')
    const applyInitialSession = initializeActiveTeamProfile(TEAM_ROOT, PROFILE)
    applyInitialSession(makeTeamSession(true))
    await flushMicrotasks()

    const { initTelemetry, isTelemetryEnabled, onTelemetryAvailable, shutdownTelemetry, track } =
      await import('./client')

    const store = makeStore()
    let scheduledStart: (() => void) | null = null
    initTelemetry(store, (start) => {
      scheduledStart = start
    })
    expect(store.getSettings().telemetry?.sharingWasOff).toBe(true)
    expect(store.getSettings().telemetry?.sharingResumedDay).toBeUndefined()
    expect(scheduledStart).toBeNull()
    expect(fakeInstances).toHaveLength(0)
    expect(isTelemetryEnabled()).toBe(false)

    const availableListener = vi.fn()
    const stopListening = onTelemetryAvailable(availableListener)

    // Lifting the live cloud veto must still keep telemetry off and never instantiate PostHog.
    observeActiveTeamSession(TEAM_ROOT, PROFILE.id, makeTeamSession(false))
    await flushMicrotasks()

    expect(fakeInstances).toHaveLength(0)
    expect(isTelemetryEnabled()).toBe(false)
    expect(availableListener).not.toHaveBeenCalled()
    expect(track('app_opened', {})).toBe(false)

    observeActiveTeamSession(TEAM_ROOT, PROFILE.id, makeTeamSession(true))
    await flushMicrotasks()
    expect(isTelemetryEnabled()).toBe(false)
    expect(track('app_opened', {})).toBe(false)

    stopListening()
    await shutdownTelemetry()
    expect(fakeInstances).toHaveLength(0)
  })

  it('never admits telemetry listeners when the cloud veto toggles while telemetry is disabled', async () => {
    // poe2: telemetry stays off in this fork regardless of cloud team policy changes.
    const { initializeActiveTeamProfile, observeActiveTeamSession } =
      await import('../orca-profiles/cloud-auth/active-team-capabilities')
    initializeActiveTeamProfile(TEAM_ROOT, PROFILE)(makeTeamSession(true))
    await flushMicrotasks()

    const { initTelemetry, isTelemetryEnabled, onTelemetryAvailable, shutdownTelemetry } =
      await import('./client')
    initTelemetry(makeStore(), () => {})
    const availableListener = vi.fn()
    const stopListening = onTelemetryAvailable(availableListener)
    expect(isTelemetryEnabled()).toBe(false)

    observeActiveTeamSession(TEAM_ROOT, PROFILE.id, makeTeamSession(false))
    await flushMicrotasks()
    expect(isTelemetryEnabled()).toBe(false)
    expect(availableListener).not.toHaveBeenCalled()

    observeActiveTeamSession(TEAM_ROOT, PROFILE.id, makeTeamSession(true))
    await flushMicrotasks()
    observeActiveTeamSession(TEAM_ROOT, PROFILE.id, makeTeamSession(false))
    await flushMicrotasks()
    expect(isTelemetryEnabled()).toBe(false)
    expect(availableListener).not.toHaveBeenCalled()

    stopListening()
    await shutdownTelemetry()
    expect(fakeInstances).toHaveLength(0)
  })
})
