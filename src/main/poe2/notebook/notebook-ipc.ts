import { ipcMain } from 'electron'
import { NOTE_CHANNELS } from '../../../shared/poe2/notebook/ai-notes'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import { lastAnswerOf } from './last-answer'
import { setNotebookTool } from './notebook-door'
import { notebookTool } from './notebook-tool'

/** The window only answers what the AI asked of the notebook. */
export function registerPoe2NotebookHandlers(): void {
  const tool = notebookTool({
    send: (asked) => sendToTrustedUIRenderer(NOTE_CHANNELS.asked, asked),
    lastAnswer: lastAnswerOf
  })
  setNotebookTool(tool.run)
  ipcMain.handle(NOTE_CHANNELS.answered, (event, id: unknown, answer: unknown) => {
    if (!isOrcaAppWindowRenderer(event.sender)) {
      throw new Error('Unauthorized renderer for PoE 2 notebook IPC')
    }
    tool.answered(id, answer)
  })
}
