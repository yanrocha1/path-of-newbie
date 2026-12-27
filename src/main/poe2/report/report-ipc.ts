import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import {
  POE2_REPORT_CHANNELS,
  type Poe2ReportPreview,
  type Poe2ReportSaved,
  type Poe2ReportSent,
  type Poe2ReportToSave
} from '../../../shared/poe2/report'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import type { Poe2BuildStore } from '../build/build-store'
import { collectReportFacts, readReportIdentity } from './report-facts'
import { reportFile, reportFileName } from './report-file'
import { redrawImage } from './report-picture'
import { isReportRequest, isReportToSave, isReportToSend } from './report-request'
import { createReportSender, reportAddress } from './report-send'
import { writeReport } from './report-text'

type ShownReport = {
  id: string
  name: string
  language: 'pt' | 'en'
  images: readonly string[]
  hasExtras: boolean
  /** Nothing written and no picture: worth saving, but nobody could tell what to look at. */
  isEmpty: boolean
}

function assertAppRenderer(sender: Electron.WebContents): void {
  if (!isOrcaAppWindowRenderer(sender)) {
    throw new Error('Unauthorized renderer for PoE 2 report IPC')
  }
}

const DATA_START = 'data:image/jpeg;base64,'

function bytesOf(image: string): Uint8Array {
  return new Uint8Array(Buffer.from(image.slice(DATA_START.length), 'base64'))
}

/** Registers the problem report: it is written here, shown, and saved only where the person says or
 *  sent only when they press. */
export function registerPoe2ReportHandlers(
  builds: Pick<Poe2BuildStore, 'getCurrent'>,
  /** The names the person gave the saved accounts. */
  accountNicknames: () => readonly string[] = () => [],
  /** Null in a copy that may send nothing: then it can only be saved. */
  address: string | null = reportAddress(app.isPackaged, process.env)
): void {
  const send = address === null ? null : createReportSender(address)
  // The picture stays here: only the texts come back, as the person left them.
  let shown: ShownReport | null = null
  // One at a time: each reads and searches everything again.
  let writing = false

  ipcMain.handle(
    POE2_REPORT_CHANNELS.preview,
    async (event, request: unknown): Promise<Poe2ReportPreview> => {
      assertAppRenderer(event.sender)
      if (writing) {
        return { ok: false, reason: 'refused' }
      }
      shown = null
      if (!isReportRequest(request)) {
        return { ok: false, reason: 'refused' }
      }
      writing = true
      try {
        const images = request.images.map(redrawImage).filter((image) => image !== null)
        if (images.length < request.images.length) {
          return { ok: false, reason: 'image' }
        }
        const facts = await collectReportFacts(request.includeBuild ? builds : null)
        const identity = await readReportIdentity(accountNicknames())
        const { summary, extras } = await writeReport(
          request,
          facts,
          identity,
          // The window that could not open has no button to send: it saves, with all it always said.
          send !== null && request.screen !== 'did-not-open'
        )
        const id = randomUUID()
        shown = {
          id,
          name: reportFileName(facts.now, request.language),
          language: request.language,
          images,
          hasExtras: extras !== null,
          isEmpty: request.happened.trim() === '' && images.length === 0
        }
        return { ok: true, id, summary, extras, images }
      } finally {
        writing = false
      }
    }
  )

  /** The one on screen, when it is what the window hands back. */
  const shownAs = (edited: Poe2ReportToSave): ShownReport | null =>
    shown && edited.id === shown.id && (edited.extras === null || shown.hasExtras) ? shown : null

  ipcMain.handle(
    POE2_REPORT_CHANNELS.save,
    async (event, edited: unknown): Promise<Poe2ReportSaved> => {
      assertAppRenderer(event.sender)
      const report = isReportToSave(edited) ? shownAs(edited) : null
      if (!isReportToSave(edited) || !report) {
        return 'expired'
      }
      const text = [edited.summary, edited.extras].filter(Boolean).join('\n\n')
      const content = reportFile({ text, images: report.images }, report.language)
      const ownerWindow = BrowserWindow.fromWebContents(event.sender)
      const options: Electron.SaveDialogOptions = {
        defaultPath: path.join(app.getPath('desktop'), report.name),
        filters: [{ name: 'HTML', extensions: ['html'] }]
      }
      try {
        const picked = ownerWindow
          ? await dialog.showSaveDialog(ownerWindow, options)
          : await dialog.showSaveDialog(options)
        if (picked.canceled || !picked.filePath) {
          return 'cancelled'
        }
        await writeFile(picked.filePath, content, 'utf8')
        return 'saved'
      } catch {
        return 'failed'
      }
    }
  )

  ipcMain.handle(POE2_REPORT_CHANNELS.canSend, (event): boolean => {
    assertAppRenderer(event.sender)
    return send !== null
  })

  ipcMain.handle(
    POE2_REPORT_CHANNELS.send,
    async (event, edited: unknown): Promise<Poe2ReportSent> => {
      assertAppRenderer(event.sender)
      if (!send) {
        return 'refused'
      }
      const report = isReportToSend(edited) ? shownAs(edited) : null
      if (!isReportToSend(edited) || !report) {
        return 'expired'
      }
      if (report.isEmpty || edited.summary.trim() === '') {
        return 'empty'
      }
      return send({
        id: edited.number,
        text: edited.summary,
        extras: edited.extras,
        photos: report.images.map(bytesOf)
      })
    }
  )
}
