import { ipcRenderer } from 'electron'
import { POE2_REPORT_CHANNELS, type Poe2MyReport } from '../../shared/poe2/report'
import type { PreloadApi } from '../api-types'

export const poe2ReportApi = {
  preview: (request) => ipcRenderer.invoke(POE2_REPORT_CHANNELS.preview, request),
  save: (report) => ipcRenderer.invoke(POE2_REPORT_CHANNELS.save, report),
  canSend: () => ipcRenderer.invoke(POE2_REPORT_CHANNELS.canSend),
  send: (report) => ipcRenderer.invoke(POE2_REPORT_CHANNELS.send, report),
  photo: () => ipcRenderer.invoke(POE2_REPORT_CHANNELS.photo),
  mine: () => ipcRenderer.invoke(POE2_REPORT_CHANNELS.mine),
  look: () => ipcRenderer.invoke(POE2_REPORT_CHANNELS.look),
  cancel: (number) => ipcRenderer.invoke(POE2_REPORT_CHANNELS.cancel, number),
  closed: () => ipcRenderer.invoke(POE2_REPORT_CHANNELS.closed),
  closedTold: () => ipcRenderer.invoke(POE2_REPORT_CHANNELS.closedTold),
  onChanged: (told) => {
    const hear = (_event: unknown, reports: Poe2MyReport[]): void => told(reports)
    ipcRenderer.on(POE2_REPORT_CHANNELS.changed, hear)
    return () => ipcRenderer.removeListener(POE2_REPORT_CHANNELS.changed, hear)
  }
} satisfies PreloadApi['poe2Report']
