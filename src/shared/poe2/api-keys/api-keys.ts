import type { KeyProviderId } from './providers'

export type SavedKey = {
  provider: KeyProviderId
  /** All the screen ever gets of it. */
  lastFour: string
}

export type ApiKeysState = {
  keys: readonly SavedKey[]
  /** The one in use; null without any. */
  active: KeyProviderId | null
  /** False when Windows cannot lock the key here, and then the app keeps none. */
  canKeep: boolean
}

export const NO_API_KEYS: ApiKeysState = { keys: [], active: null, canKeep: true }

export type SaveKeyResult =
  | { ok: true }
  | { ok: false; reason: 'cannotLock' | 'notAKey' | 'failed' }

/** What the smallest question to the provider came back with. */
export const KEY_TEST_RESULTS = [
  'works',
  'wrongKey',
  'noCredit',
  'limit',
  'offline',
  'slow',
  'busy',
  'noModel',
  'failed'
] as const
export type KeyTestResult = (typeof KEY_TEST_RESULTS)[number]

/** What OpenCode tells of a conversation; no cost when it does not know the price. */
export type KeySpendTold = { tokens: number; dollars: number | null }

export const API_KEYS_REQUESTS = {
  getState: 'poe2-api-keys:get-state',
  save: 'poe2-api-keys:save',
  use: 'poe2-api-keys:use',
  erase: 'poe2-api-keys:erase',
  test: 'poe2-api-keys:test',
  spend: 'poe2-api-keys:spend'
} as const

export const API_KEYS_CHANGED = 'poe2-api-keys:changed'

export type Poe2ApiKeysApi = {
  getState: () => Promise<ApiKeysState>
  /** Keeps the key and puts its provider in use. It never comes back to the screen. */
  save: (provider: KeyProviderId, key: string) => Promise<SaveKeyResult>
  use: (provider: KeyProviderId) => Promise<void>
  erase: (provider: KeyProviderId) => Promise<void>
  /** One smallest question to that model, paid by the person's key. Only ever by a click. */
  test: (model: string) => Promise<KeyTestResult>
  /** Null while OpenCode said nothing of that conversation. */
  spend: (sessionId: string) => Promise<KeySpendTold | null>
  onChanged: (callback: (state: ApiKeysState) => void) => () => void
}
