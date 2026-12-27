import type { KeyProviderId } from '../../../shared/poe2/api-keys/providers'
import { setChatsOfAccess, type ChatOfAccess } from '../access/ai-access'
import { KEY_AGENT } from './key-agent'
import { ApiKeyStore, setApiKeys } from './key-store'

/** Invented, in the shape of each company's. None ever opened anything. */
export const PRETEND_KEYS: Record<KeyProviderId, string> = {
  deepseek: 'sk-inventada0000deepseek1111aaaa',
  openrouter: 'sk-or-v1-inventada0000router2222bbbb',
  google: 'AIzaInventada0000googleXX3333cccc'
}

/** Turns letters around, so the file shows nothing of what went in. */
export const PRETEND_LOCK = {
  encryptString: (text: string): Buffer =>
    Buffer.from(Buffer.from(text, 'utf8').map((byte) => byte ^ 0x5a)),
  decryptString: (locked: Buffer): string =>
    Buffer.from(locked.map((byte) => byte ^ 0x5a)).toString('utf8')
}

export const keyChat = (model: string, permissionMode = 'ask'): ChatOfAccess => ({
  provider: KEY_AGENT,
  permissionMode,
  options: { model }
})

/** The pretend key of each provider named, kept in that folder and used by every conversation. */
export function pretendKeys(
  folder: string,
  providers: readonly KeyProviderId[],
  chat: ChatOfAccess
): ApiKeyStore {
  const store = new ApiKeyStore(folder, PRETEND_LOCK, () => true)
  for (const provider of providers) {
    store.save(provider, PRETEND_KEYS[provider])
  }
  setApiKeys(store)
  setChatsOfAccess(() => chat)
  return store
}

export function forgetPretendKeys(): void {
  setApiKeys(null)
  setChatsOfAccess(() => null)
}
