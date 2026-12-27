import { ipcRenderer } from 'electron'
import {
  API_KEYS_CHANGED,
  API_KEYS_REQUESTS,
  type ApiKeysState
} from '../../shared/poe2/api-keys/api-keys'
import type { PreloadApi } from '../api-types'

export const poe2ApiKeysApi = {
  getState: () => ipcRenderer.invoke(API_KEYS_REQUESTS.getState),
  save: (provider, key) => ipcRenderer.invoke(API_KEYS_REQUESTS.save, provider, key),
  use: (provider) => ipcRenderer.invoke(API_KEYS_REQUESTS.use, provider),
  erase: (provider) => ipcRenderer.invoke(API_KEYS_REQUESTS.erase, provider),
  test: (model) => ipcRenderer.invoke(API_KEYS_REQUESTS.test, model),
  spend: (sessionId) => ipcRenderer.invoke(API_KEYS_REQUESTS.spend, sessionId),
  onChanged: (callback) => {
    const listener = (_event: unknown, state: ApiKeysState): void => callback(state)
    ipcRenderer.on(API_KEYS_CHANGED, listener)
    return () => ipcRenderer.removeListener(API_KEYS_CHANGED, listener)
  }
} satisfies PreloadApi['poe2ApiKeys']
