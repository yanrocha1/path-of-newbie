import { app, BrowserWindow, ipcMain } from 'electron'
import {
  API_KEYS_CHANGED,
  API_KEYS_REQUESTS,
  type ApiKeysState,
  type KeyTestResult
} from '../../../shared/poe2/api-keys/api-keys'
import {
  isKeyProviderId,
  providerOfModel,
  type KeyProviderId
} from '../../../shared/poe2/api-keys/providers'
import { isAiHere } from '../../../shared/poe2/ais-here'
import { getSecretStore } from '../../../shared/secure-storage/secret-store'
import { assessSecretProtection } from '../../host/electron-secret-store'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { getMainHttpClient } from '../../network/http-client'
import { KEY_AGENT } from './key-agent'
import { ApiKeyStore, setApiKeys } from './key-store'
import { spendOf } from './key-spend'
import { closeEveryKeyState, closeKeyStatesOf } from './key-state'
import { stopKeyChats } from './stop-key-chats'
import { testKey } from './key-test'

function handle(channel: string, answer: (...values: unknown[]) => unknown): void {
  ipcMain.handle(channel, (event, ...values: unknown[]) => {
    if (!isOrcaAppWindowRenderer(event.sender)) {
      throw new Error('Unauthorized renderer for API keys IPC')
    }
    return answer(...values)
  })
}

const canLock = (): boolean => {
  try {
    return assessSecretProtection().level === 'os'
  } catch {
    return false
  }
}

async function stopEverythingOf(provider: KeyProviderId): Promise<void> {
  await stopKeyChats(provider)
  await closeKeyStatesOf(provider)
}

/** Keeps, tests and erases the person's keys. A key comes in once and never goes back out. */
export function registerPoe2ApiKeys(): void {
  if (!isAiHere(KEY_AGENT)) {
    // The keys stay on the disk, locked, for the version that has this AI again.
    handle(API_KEYS_REQUESTS.getState, (): ApiKeysState => ({
      keys: [],
      active: null,
      canKeep: false
    }))
    return
  }
  const store = new ApiKeyStore(
    app.getPath('userData'),
    {
      encryptString: (text) => getSecretStore().encryptString(text),
      decryptString: (cipher) => getSecretStore().decryptString(cipher)
    },
    canLock,
    (state) => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
          window.webContents.send(API_KEYS_CHANGED, state)
        }
      }
    }
  )
  setApiKeys(store)
  void closeEveryKeyState(store.userDataDir)
  app.on('will-quit', () => void closeEveryKeyState(store.userDataDir, false))
  const providerIn = (value: unknown) => {
    if (!isKeyProviderId(value)) {
      throw new Error('Unknown provider')
    }
    return value
  }
  handle(API_KEYS_REQUESTS.getState, () => store.state())
  handle(API_KEYS_REQUESTS.save, async (provider, key) => {
    const id = providerIn(provider)
    const saved =
      typeof key === 'string' ? store.save(id, key) : { ok: false as const, reason: 'notAKey' }
    if (saved.ok) {
      // A program already open still holds the old one.
      await stopEverythingOf(id)
    }
    return saved
  })
  handle(API_KEYS_REQUESTS.use, (provider) => store.use(providerIn(provider)))
  handle(API_KEYS_REQUESTS.erase, async (provider) => {
    const id = providerIn(provider)
    store.erase(id)
    await stopEverythingOf(id)
  })
  handle(API_KEYS_REQUESTS.spend, (sessionId) => spendOf(String(sessionId)))
  handle(API_KEYS_REQUESTS.test, async (model): Promise<KeyTestResult> => {
    const provider = providerOfModel(model)
    const key = provider && store.key(provider)
    return provider && key && typeof model === 'string'
      ? testKey({
          provider,
          key,
          model: model.slice(provider.length + 1),
          fetch: (url, init) => getMainHttpClient().fetch(url, init)
        })
      : 'failed'
  })
}
