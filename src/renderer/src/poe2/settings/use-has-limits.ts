import { useEffect } from 'react'
import { POE2_LIMIT_WINDOWS, type Poe2AccountsState } from '../../../../shared/poe2/accounts'
import { readAccounts, useAccountsState } from '../accounts/accounts-store'
import { usedOf } from './accounts/limit-words'

/** Whether the accounts page has any usage number to show now. */
export function hasLimits({ accounts }: Pick<Poe2AccountsState, 'accounts'>): boolean {
  return accounts.some(
    ({ needsSignIn, limits }) =>
      !needsSignIn && POE2_LIMIT_WINDOWS.some((name) => usedOf(limits[name] ?? null) !== null)
  )
}

export function useHasLimits(): boolean {
  useEffect(() => {
    readAccounts().catch((error: unknown) =>
      console.error('[poe2] the limits were not read', error)
    )
  }, [])
  return useAccountsState(({ state }) => state !== null && hasLimits(state))
}
