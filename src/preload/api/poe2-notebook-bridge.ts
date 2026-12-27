import { ipcRenderer } from 'electron'
import { NOTE_CHANNELS, type NoteAsked } from '../../shared/poe2/notebook/ai-notes'
import type { PreloadApi } from '../api-types'

export const poe2NotebookApi = {
  onAsked: (callback) => {
    const listener = (_event: unknown, asked: NoteAsked): void => callback(asked)
    ipcRenderer.on(NOTE_CHANNELS.asked, listener)
    return () => ipcRenderer.removeListener(NOTE_CHANNELS.asked, listener)
  },
  answered: (id, answer) => ipcRenderer.invoke(NOTE_CHANNELS.answered, id, answer)
} satisfies PreloadApi['poe2Notebook']
