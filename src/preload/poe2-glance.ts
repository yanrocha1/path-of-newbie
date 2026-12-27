// The whole preload of the second screen, the mini window and the answer over the game: they get these functions only.
import { contextBridge, ipcRenderer } from 'electron'
import { picturesDoor } from './api/poe2-pictures-bridge'
import type { GlanceView, Poe2GlanceApi } from '../shared/poe2/windows/glance'
import { POE2_WINDOWS_CHANNELS } from '../shared/poe2/windows/windows-state'

const api: Poe2GlanceApi = {
  look: () => ipcRenderer.invoke(POE2_WINDOWS_CHANNELS.look),
  ask: (question) => ipcRenderer.invoke(POE2_WINDOWS_CHANNELS.ask, question),
  act: (act) => ipcRenderer.invoke(POE2_WINDOWS_CHANNELS.act, act),
  tree: (version) => ipcRenderer.invoke(POE2_WINDOWS_CHANNELS.tree, version),
  pictures: picturesDoor,
  onLooked: (callback) => {
    const listener = (_event: unknown, view: GlanceView): void => callback(view)
    ipcRenderer.on(POE2_WINDOWS_CHANNELS.looked, listener)
    return () => ipcRenderer.removeListener(POE2_WINDOWS_CHANNELS.looked, listener)
  }
}

contextBridge.exposeInMainWorld('poe2Glance', api)
