import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import {
  isDocumentId,
  POE2_DOCUMENTS_CHANNELS,
  type FileSaved,
  type FileToSave
} from '../../../shared/poe2/documents'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import { getDefaultFloatingWorkspacePath } from '../../ipc/worktrees/floating-workspace-directory'
import { readCompanionChoices } from '../companion-folder'
import { attachedPicture } from '../attachments/attachments-door'
import { redrawImage } from '../report/report-picture'
import { writeWhole } from '../saved-data/held-files'
import { documentsDesk, type DocumentsDesk } from './documents-desk'
import { setDocuments } from './documents-door'
import { documentsShelf } from './documents-shelf'

/** As wide as a page ever shows it. */
const WIDEST_PICTURE = 1280
const LARGEST_FILE = 40_000_000

/** A copy with only what it has, and a name that leads to no other folder; or null. */
export function fileToSave(raw: unknown): FileToSave | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null
  }
  const { name, html, ...rest }: Partial<Record<string, unknown>> = { ...raw }
  return typeof name === 'string' &&
    /^[^\\/:*?"<>|]{1,80}\.html$/.test(name) &&
    typeof html === 'string' &&
    html.length <= LARGEST_FILE &&
    Object.keys(rest).length === 0
    ? { name, html }
    : null
}

/** The pages the AI makes. The window only names one of them, or gives the finished file of one to be
 *  written where the person says. */
export function registerPoe2Documents(folder: () => string): DocumentsDesk {
  const desk = documentsDesk({
    shelf: documentsShelf(folder),
    spoilers: async () => (await readCompanionChoices(getDefaultFloatingWorkspacePath())).spoilers,
    picture: async (chat, written) => {
      const bytes = await attachedPicture(chat, written)
      return bytes && redrawImage(bytes, WIDEST_PICTURE)
    },
    tell: (news) => sendToTrustedUIRenderer(POE2_DOCUMENTS_CHANNELS.changed, news)
  })
  setDocuments(desk)

  const handle = <T>(
    channel: string,
    answer: (raw: unknown, sender: Electron.WebContents) => Promise<T>
  ): void =>
    ipcMain.handle(channel, (event, ...asked: unknown[]) => {
      if (!isOrcaAppWindowRenderer(event.sender)) {
        throw new Error('Unauthorized renderer for PoE 2 documents IPC')
      }
      if (asked.length > 1) {
        throw new Error('Invalid PoE 2 documents request')
      }
      return answer(asked[0], event.sender)
    })
  handle(POE2_DOCUMENTS_CHANNELS.get, () => desk.get())
  for (const name of ['leave', 'comeBack', 'undo', 'erase'] as const) {
    handle(POE2_DOCUMENTS_CHANNELS[name], async (id) => {
      if (!isDocumentId(id)) {
        throw new Error('Invalid PoE 2 documents request')
      }
      await desk[name](id)
    })
  }
  handle(POE2_DOCUMENTS_CHANNELS.save, async (raw, sender): Promise<FileSaved> => {
    const file = fileToSave(raw)
    if (!file) {
      throw new Error('Invalid PoE 2 documents request')
    }
    const options: Electron.SaveDialogOptions = {
      defaultPath: path.join(app.getPath('downloads'), file.name),
      filters: [{ name: 'HTML', extensions: ['html'] }]
    }
    const owner = BrowserWindow.fromWebContents(sender)
    const picked = owner
      ? await dialog.showSaveDialog(owner, options)
      : await dialog.showSaveDialog(options)
    if (picked.canceled || !picked.filePath) {
      return { saved: null }
    }
    await writeWhole(picked.filePath, file.html)
    return { saved: path.basename(picked.filePath) }
  })
  return desk
}
