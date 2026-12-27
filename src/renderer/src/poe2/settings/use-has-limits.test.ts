// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Poe2Account, Poe2AccountsState } from '../../../../shared/poe2/accounts'
import { forgetAccounts } from '../accounts/accounts-store'
import { hasLimits, useHasLimits } from './use-has-limits'

const account = (usedPercent: number | null, needsSignIn = false): Poe2Account => ({
  id: 'a',
  person: 'someone',
  ai: 'claude',
  name: 'Conta',
  email: null,
  plan: null,
  active: true,
  needsSignIn,
  old: false,
  limits: {
    fiveHours: null,
    week: { usedPercent, resetsAt: null },
    readAt: null,
    state: usedPercent === null ? 'unknown' : 'ok'
  }
})

afterEach(() => {
  cleanup()
  forgetAccounts()
  vi.unstubAllGlobals()
})

it('has limits only with a number to show', () => {
  expect(hasLimits({ accounts: [] })).toBe(false)
  expect(hasLimits({ accounts: [account(null)] })).toBe(false)
  expect(hasLimits({ accounts: [account(40, true)] })).toBe(false)
  expect(hasLimits({ accounts: [account(null), account(0)] })).toBe(true)
})

it('follows the accounts, and the newest answer wins', async () => {
  let tell: (state: Poe2AccountsState) => void = () => {}
  let answer: (state: Poe2AccountsState) => void = () => {}
  vi.stubGlobal('api', {
    poe2Accounts: {
      get: () => new Promise<Poe2AccountsState>((resolve) => (answer = resolve)),
      onChanged: (callback: typeof tell) => {
        tell = callback
        return () => {}
      }
    }
  })
  const { result } = renderHook(useHasLimits)
  act(() => tell({ accounts: [account(12)], withoutAccount: [] }))
  await act(async () => answer({ accounts: [], withoutAccount: ['claude'] }))
  expect(result.current).toBe(true)
})
