import { ipcRenderer } from 'electron'
import { POE2_PLAN_CHANNELS, type PlanNews } from '../../shared/poe2/plan'
import type { PreloadApi } from '../api-types'

export const poe2PlanApi = {
  start: (request) => ipcRenderer.invoke(POE2_PLAN_CHANNELS.start, request),
  cancel: (id) => ipcRenderer.invoke(POE2_PLAN_CHANNELS.cancel, id),
  get: (id) => ipcRenderer.invoke(POE2_PLAN_CHANNELS.get, id),
  accept: (id, step) => ipcRenderer.invoke(POE2_PLAN_CHANNELS.accept, id, step),
  undo: (id, step) => ipcRenderer.invoke(POE2_PLAN_CHANNELS.undo, id, step),
  onChanged: (callback) => {
    const listener = (_event: unknown, news: PlanNews): void => callback(news)
    ipcRenderer.on(POE2_PLAN_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_PLAN_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Plan']
