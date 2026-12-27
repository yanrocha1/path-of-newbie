import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { SecretStore } from '../../../shared/secure-storage/secret-store'
import type { ApiKeysState, SaveKeyResult } from '../../../shared/poe2/api-keys/api-keys'
import {
  isKeyProviderId,
  KEY_PROVIDERS,
  type KeyProviderId
} from '../../../shared/poe2/api-keys/providers'

/** In the app's data, which no AI may reach, and in no copy the app makes of the person's data. */
export const API_KEYS_FILE = 'poe2-api-keys.json'

const LONGEST_KEY = 400

/** Printable and in one piece: anything else was pasted by mistake, and would break the request. */
export const looksLikeKey = (key: string): boolean =>
  key.length >= 8 && key.length <= LONGEST_KEY && /^[\x21-\x7e]+$/.test(key)

type Saved = { active: KeyProviderId | null; locked: Partial<Record<KeyProviderId, string>> }

const NOTHING: Saved = { active: null, locked: {} }

/** The person's keys, each locked by Windows for this Windows user. In the open they exist only in
 *  this process's memory, for as long as a launch or a test takes. */
export class ApiKeyStore {
  private readonly file: string
  private saved: Saved

  constructor(
    readonly userDataDir: string,
    private readonly lock: Pick<SecretStore, 'encryptString' | 'decryptString'>,
    /** Only a real lock of the system counts: a built-in password hides nothing. */
    private readonly canLock: () => boolean,
    private readonly onChanged: (state: ApiKeysState) => void = () => {}
  ) {
    this.file = path.join(userDataDir, API_KEYS_FILE)
    this.saved = this.read()
  }

  state(): ApiKeysState {
    const keys = KEY_PROVIDERS.flatMap((provider) => {
      const key = this.key(provider)
      return key === null ? [] : [{ provider, lastFour: key.slice(-4) }]
    })
    const active = keys.some(({ provider }) => provider === this.saved.active)
      ? this.saved.active
      : null
    return { keys, active, canKeep: this.canLock() }
  }

  /** Null without one, or when this Windows can no longer open it. */
  key(provider: KeyProviderId): string | null {
    const locked = this.saved.locked[provider]
    if (!locked || !this.canLock()) {
      return null
    }
    try {
      return this.lock.decryptString(Buffer.from(locked, 'base64')) || null
    } catch {
      return null
    }
  }

  active(): KeyProviderId | null {
    return this.saved.active
  }

  save(provider: KeyProviderId, typed: string): SaveKeyResult {
    const key = typed.trim()
    if (!looksLikeKey(key)) {
      return { ok: false, reason: 'notAKey' }
    }
    if (!this.canLock()) {
      return { ok: false, reason: 'cannotLock' }
    }
    try {
      const locked = this.lock.encryptString(key)
      if (locked.includes(key) || this.lock.decryptString(locked) !== key) {
        return { ok: false, reason: 'cannotLock' }
      }
      this.write({
        active: provider,
        locked: { ...this.saved.locked, [provider]: locked.toString('base64') }
      })
      return { ok: true }
    } catch {
      // The error stays unsaid: it could carry what was being locked.
      console.error('[poe2] a key was not kept')
      return { ok: false, reason: 'failed' }
    }
  }

  use(provider: KeyProviderId): void {
    if (this.saved.locked[provider]) {
      this.write({ ...this.saved, active: provider })
    }
  }

  erase(provider: KeyProviderId): void {
    const { [provider]: _gone, ...locked } = this.saved.locked
    const left = KEY_PROVIDERS.find((id) => locked[id]) ?? null
    this.write({ active: this.saved.active === provider ? left : this.saved.active, locked })
  }

  private read(): Saved {
    try {
      const found: { active?: unknown; locked?: unknown } | null = JSON.parse(
        readFileSync(this.file, 'utf8')
      )
      const kept: Record<string, unknown> = Object(found?.locked)
      const locked = Object.fromEntries(
        KEY_PROVIDERS.flatMap((id) => (typeof kept[id] === 'string' ? [[id, kept[id]]] : []))
      )
      return { active: isKeyProviderId(found?.active) ? found.active : null, locked }
    } catch {
      return NOTHING
    }
  }

  private write(next: Saved): void {
    if (Object.keys(next.locked).length === 0) {
      rmSync(this.file, { force: true })
    } else {
      const draft = `${this.file}.tmp`
      writeFileSync(draft, JSON.stringify(next), { encoding: 'utf8', mode: 0o600 })
      renameSync(draft, this.file)
    }
    this.saved = next
    this.onChanged(this.state())
  }
}

let current: ApiKeyStore | null = null

export function setApiKeys(store: ApiKeyStore | null): void {
  current = store
}

export const apiKeys = (): ApiKeyStore | null => current

/** The last fence, for what a tool brings back: a saved key never goes into a conversation. */
export function hideKeys(text: string): string {
  let safe = text
  for (const provider of KEY_PROVIDERS) {
    const key = current?.key(provider)
    if (key) {
      safe = safe.replaceAll(key, '[key]')
    }
  }
  return safe
}

/** The same for an error, whose words go to the conversation, to the log and to a report. */
export function withoutKeys(error: unknown): unknown {
  if (error instanceof Error) {
    error.message = hideKeys(error.message)
    if (error.stack) {
      error.stack = hideKeys(error.stack)
    }
    if ('data' in error && error.data !== undefined) {
      const safe = JSON.parse(hideKeys(JSON.stringify(error.data)))
      Object.defineProperty(error, 'data', { value: safe, enumerable: true })
    }
  }
  return error
}
