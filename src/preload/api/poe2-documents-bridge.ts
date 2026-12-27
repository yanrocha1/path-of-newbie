import { ipcRenderer } from 'electron'
import {
  POE2_DOCUMENTS_CHANNELS,
  type DocumentNews
} from '../../shared/poe2/documents/kept-document'
import type { PreloadApi } from '../api-types'

export const poe2DocumentsApi = {
  get: () => ipcRenderer.invoke(POE2_DOCUMENTS_CHANNELS.get),
  leave: (id) => ipcRenderer.invoke(POE2_DOCUMENTS_CHANNELS.leave, id),
  comeBack: (id) => ipcRenderer.invoke(POE2_DOCUMENTS_CHANNELS.comeBack, id),
  undo: (id) => ipcRenderer.invoke(POE2_DOCUMENTS_CHANNELS.undo, id),
  erase: (id) => ipcRenderer.invoke(POE2_DOCUMENTS_CHANNELS.erase, id),
  save: (file) => ipcRenderer.invoke(POE2_DOCUMENTS_CHANNELS.save, file),
  onChanged: (callback) => {
    const listener = (_event: unknown, news: DocumentNews): void => callback(news)
    ipcRenderer.on(POE2_DOCUMENTS_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_DOCUMENTS_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Documents']
