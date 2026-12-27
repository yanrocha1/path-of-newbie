// @vitest-environment happy-dom

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { aiById } from '../ai/ai-registry'
import { useAccount } from './use-account'

vi.mock('../accounts/accounts-store', async (original) => ({
  ...(await original<object>()),
  readAccounts: async () => {}
}))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('looks again when asked, though the look before it never answered', async () => {
  vi.useFakeTimers()
  const refreshAgents = vi
    .fn<() => Promise<{ agents: string[] }>>()
    .mockReturnValueOnce(new Promise(() => {}))
    .mockResolvedValue({ agents: ['claude'] })
  vi.stubGlobal('api', { preflight: { refreshAgents } })
  const { result } = renderHook(() => useAccount(aiById('claude')))
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(result.current.installed).toBeNull()
  await act(async () => result.current.checkAgain())
  expect(result.current.installed).toBe(true)
})
