import { ipcRenderer } from 'electron'
import { ATTACHMENT_CHANNELS } from '../../shared/poe2/attachments'
import type { PreloadApi } from '../api-types'

export const poe2AttachmentsApi = {
  keep: (file) => ipcRenderer.invoke(ATTACHMENT_CHANNELS.keep, file),
  look: (paths) => ipcRenderer.invoke(ATTACHMENT_CHANNELS.look, paths),
  open: (path) => ipcRenderer.invoke(ATTACHMENT_CHANNELS.open, path)
} satisfies PreloadApi['poe2Attachments']
