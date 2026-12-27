import { ipcRenderer } from 'electron'
import { WEB_CHANNELS, type WebEvent } from '../../shared/poe2/web'
import type { PreloadApi } from '../api-types'

export const poe2WebApi = {
  answer: (id, answer) => ipcRenderer.invoke(WEB_CHANNELS.answer, id, answer),
  forgetSites: () => ipcRenderer.invoke(WEB_CHANNELS.forgetSites),
  pressed: (page) => ipcRenderer.invoke(WEB_CHANNELS.pressed, page),
  onEvent: (callback) => {
    const listener = (_event: unknown, payload: WebEvent): void => callback(payload)
    ipcRenderer.on(WEB_CHANNELS.event, listener)
    return () => ipcRenderer.removeListener(WEB_CHANNELS.event, listener)
  }
} satisfies PreloadApi['poe2Web']
