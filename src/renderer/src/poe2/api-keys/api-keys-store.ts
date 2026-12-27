import { useEffect } from 'react'
import { create } from 'zustand'
import type { ApiKeysState } from '../../../../shared/poe2/api-keys/api-keys'
import type { KeyProviderId } from '../../../../shared/poe2/api-keys/providers'

/** Null until main answers. The key itself is never here. */
export const useApiKeys = create<{ state: ApiKeysState | null }>(() => ({ state: null }))

let stop: (() => void) | null = null

/** Asks main and waits: afterwards the store holds what it keeps now. */
export async function readApiKeys(): Promise<void> {
  stop ??= window.api.poe2ApiKeys.onChanged((state) => useApiKeys.setState({ state }))
  useApiKeys.setState({ state: await window.api.poe2ApiKeys.getState() })
}

export function useApiKeysRead(): ApiKeysState | null {
  useEffect(() => {
    if (!useApiKeys.getState().state) {
      readApiKeys().catch((error: unknown) =>
        console.error('[poe2] the API keys were not read', (error as Error).name)
      )
    }
  }, [])
  return useApiKeys((store) => store.state)
}

export const activeProvider = (): KeyProviderId | null =>
  useApiKeys.getState().state?.active ?? null
