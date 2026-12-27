import { ipcRenderer } from 'electron'
import {
  POE2_WINDOWS_CHANNELS,
  type Poe2WindowsState
} from '../../shared/poe2/windows/windows-state'
import type { PlayingAct } from '../../shared/poe2/windows/playing-acts'
import type { SentQuestion } from '../../shared/poe2/windows/question'
import type { PreloadApi } from '../api-types'

export const poe2WindowsApi = {
  get: () => ipcRenderer.invoke(POE2_WINDOWS_CHANNELS.get),
  change: (change) => ipcRenderer.invoke(POE2_WINDOWS_CHANNELS.change, change),
  publish: (report) => ipcRenderer.invoke(POE2_WINDOWS_CHANNELS.publish, report),
  answerQuestion: (id, outcome) =>
    ipcRenderer.invoke(POE2_WINDOWS_CHANNELS.answerQuestion, id, outcome),
  onChanged: (callback) => {
    const listener = (_event: unknown, state: Poe2WindowsState): void => callback(state)
    ipcRenderer.on(POE2_WINDOWS_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_WINDOWS_CHANNELS.changed, listener)
  },
  onAsked: (callback) => {
    const listener = (_event: unknown, question: SentQuestion): void => callback(question)
    ipcRenderer.on(POE2_WINDOWS_CHANNELS.asked, listener)
    return () => ipcRenderer.removeListener(POE2_WINDOWS_CHANNELS.asked, listener)
  },
  onOpenChat: (callback) => {
    const listener = (_event: unknown, id: string): void => callback(id)
    ipcRenderer.on(POE2_WINDOWS_CHANNELS.openChat, listener)
    return () => ipcRenderer.removeListener(POE2_WINDOWS_CHANNELS.openChat, listener)
  },
  onPlaying: (callback) => {
    const listener = (_event: unknown, act: PlayingAct): void => callback(act)
    ipcRenderer.on(POE2_WINDOWS_CHANNELS.playing, listener)
    return () => ipcRenderer.removeListener(POE2_WINDOWS_CHANNELS.playing, listener)
  }
} satisfies PreloadApi['poe2Windows']
