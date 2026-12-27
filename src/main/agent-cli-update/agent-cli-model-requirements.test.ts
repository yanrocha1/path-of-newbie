import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import bundled from './agent-cli-model-requirements.json'

const { fetch } = vi.hoisted(() => ({ fetch: vi.fn() }))

vi.mock('../network/http-client', () => ({ getMainHttpClient: () => ({ fetch }) }))

describe('readModelsNeedingCliUpdate', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.resetModules()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-11T00:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('uses only the bundled list without fetching from Orca even after cache and backoff windows', async () => {
    // poe2: remote fetches from stablyai/orca are disabled; the bundled list is always used.
    const { readModelsNeedingCliUpdate } = await import('./agent-cli-model-requirements')

    expect(await readModelsNeedingCliUpdate('codex', '0.170.0', '0.171.0')).toEqual([])
    expect(fetch).not.toHaveBeenCalled()

    vi.setSystemTime(Date.now() + 60_000)
    expect(await readModelsNeedingCliUpdate('codex', '0.169.0', '0.169.1')).toEqual([
      { id: 'gpt-6.2-sol', name: 'GPT-6.2-Sol', minVersion: '0.169.1' },
      { id: 'gpt-6.2-astra', name: 'GPT-6.2-Astra', minVersion: '0.169.1' }
    ])
    expect(fetch).not.toHaveBeenCalled()

    vi.setSystemTime(Date.now() + 60 * 60_000)
    expect(await readModelsNeedingCliUpdate('codex', '0.170.0', '0.171.0')).toEqual([])
    expect(fetch).not.toHaveBeenCalled()
  })

  it('keeps on-demand refresh on the bundled list with changed: false and no network call', async () => {
    // poe2: on-demand refresh returns the bundled requirements without contacting GitHub.
    const { readModelsNeedingCliUpdate, refreshModelRequirementsOnDemand } =
      await import('./agent-cli-model-requirements')

    await readModelsNeedingCliUpdate('codex', '0.170.0', '0.171.0')
    vi.setSystemTime(Date.now() + 5 * 60_000)
    expect(await refreshModelRequirementsOnDemand()).toEqual({ list: bundled, changed: false })

    vi.setSystemTime(Date.now() + 60 * 60_000)
    expect(await refreshModelRequirementsOnDemand()).toEqual({ list: bundled, changed: false })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('splits models into reachable updates vs. channel-lagged models', async () => {
    const { splitModelsNeedingCliUpdate } = await import('./agent-cli-model-requirements')
    const list = {
      models: [
        { agent: 'claude', id: 'claude-opus-5-5', name: 'Opus 5.5', minVersion: '2.1.280' },
        { agent: 'claude', id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', minVersion: '2.1.275' },
        { agent: 'claude', id: 'claude-haiku-5-5', name: 'Haiku 5.5', minVersion: '2.1.270' }
      ]
    }
    expect(splitModelsNeedingCliUpdate(list, 'claude', '2.1.270', '2.1.275')).toEqual({
      reachable: [{ id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', minVersion: '2.1.275' }],
      channelLagged: [{ id: 'claude-opus-5-5', name: 'Opus 5.5', minVersion: '2.1.280' }]
    })
  })
})
