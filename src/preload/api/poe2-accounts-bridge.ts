import { ipcRenderer } from 'electron'
import { POE2_ACCOUNTS_CHANNELS, type Poe2AccountsState } from '../../shared/poe2/accounts'
import type { PreloadApi } from '../api-types'

export const poe2AccountsApi = {
  get: () => ipcRenderer.invoke(POE2_ACCOUNTS_CHANNELS.get),
  select: (id) => ipcRenderer.invoke(POE2_ACCOUNTS_CHANNELS.select, id),
  refreshLimits: (id) => ipcRenderer.invoke(POE2_ACCOUNTS_CHANNELS.refreshLimits, id),
  rename: (id, name) => ipcRenderer.invoke(POE2_ACCOUNTS_CHANNELS.rename, id, name),
  remove: (id) => ipcRenderer.invoke(POE2_ACCOUNTS_CHANNELS.remove, id),
  onChanged: (callback) => {
    const listener = (_event: unknown, state: Poe2AccountsState): void => callback(state)
    ipcRenderer.on(POE2_ACCOUNTS_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_ACCOUNTS_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Accounts']
