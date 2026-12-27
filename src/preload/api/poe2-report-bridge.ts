import { ipcRenderer } from 'electron'
import { POE2_REPORT_CHANNELS } from '../../shared/poe2/report'
import type { PreloadApi } from '../api-types'

export const poe2ReportApi = {
  preview: (request) => ipcRenderer.invoke(POE2_REPORT_CHANNELS.preview, request),
  save: (report) => ipcRenderer.invoke(POE2_REPORT_CHANNELS.save, report),
  canSend: () => ipcRenderer.invoke(POE2_REPORT_CHANNELS.canSend),
  send: (report) => ipcRenderer.invoke(POE2_REPORT_CHANNELS.send, report)
} satisfies PreloadApi['poe2Report']
