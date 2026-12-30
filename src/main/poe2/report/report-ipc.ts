import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, net } from 'electron'
import {
  POE2_REPORT_CHANNELS,
  type Poe2MyReport,
  type Poe2ReportKind,
  type Poe2ReportPreview,
  type Poe2ReportSaved,
  type Poe2ReportSent,
  type Poe2ReportToSave
} from '../../../shared/poe2/report'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import type { Poe2BuildStore } from '../build/build-store'
import { reportsShelf } from './my-reports'
import { createReportDesk } from './report-desk'
import { collectReportFacts, readReportIdentity } from './report-facts'
import { reportFile, reportFileName } from './report-file'
import { redrawImage, smallPicture, WEBP_START } from './report-picture'
import { isReportNumber } from '../../../shared/poe2/report/sent-report'
import { isReportRequest, isReportToSave, isReportToSend } from './report-request'
import { reportAddress } from './report-send'
import { writeReport, type WrittenReport } from './report-text'

type ShownReport = {
  id: string
  name: string
  language: 'pt' | 'en'
  images: readonly string[]
  hasExtras: boolean
  /** Nothing written and no picture: worth saving, but nobody could tell what to look at. */
  isEmpty: boolean
  kind: Poe2ReportKind
  screen: string
  said: WrittenReport['said']
  /** How the person's own list shows it. */
  start: string
}

type OnThisPc = {
  /** Where the person's own reports are kept. */
  folder: () => string
  /** When the app was last open, if it then closed by itself. */
  crashedAt: number | null
}

const FIRST_LOOK_MS = 30_000
const LOOK_AGAIN_MS = 60_000

function assertAppRenderer(sender: Electron.WebContents): void {
  if (!isOrcaAppWindowRenderer(sender)) {
    throw new Error('Unauthorized renderer for PoE 2 report IPC')
  }
}

function bytesOf(image: string): Uint8Array {
  return new Uint8Array(Buffer.from(image.slice(WEBP_START.length), 'base64'))
}

/** Registers the problem report: it is written here, shown, and saved only where the person says or
 *  sent only after they press. */
export function registerPoe2ReportHandlers(
  builds: Pick<Poe2BuildStore, 'getCurrent'>,
  /** The names the person gave the saved accounts. */
  accountNicknames: () => readonly string[] = () => [],
  /** Null in a copy that may send nothing: then it can only be saved. */
  address: string | null = reportAddress(app.isPackaged, process.env),
  { folder, crashedAt }: OnThisPc = { folder: () => app.getPath('userData'), crashedAt: null }
): { forget: () => Promise<boolean> } {
  const shelf = reportsShelf(folder)
  const desk =
    address === null
      ? null
      : createReportDesk({
          shelf,
          address,
          isOnline: () => net.isOnline(),
          tell: (reports) => sendToTrustedUIRenderer(POE2_REPORT_CHANNELS.changed, reports)
        })
  if (desk) {
    const look = (): void => {
      desk.tick().catch((error: unknown) => console.error('[poe2] the reports wait', error))
    }
    setTimeout(look, FIRST_LOOK_MS).unref()
    setInterval(look, LOOK_AGAIN_MS).unref()
  }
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
        const images = request.images
          .map(request.screen === 'did-not-open' ? redrawImage : smallPicture)
          .filter((image) => image !== null)
        if (images.length < request.images.length) {
          return { ok: false, reason: 'image' }
        }
        const facts = await collectReportFacts(request.includeBuild ? builds : null)
        const identity = await readReportIdentity(accountNicknames())
        const { summary, extras, said } = await writeReport(
          request,
          facts,
          identity,
          // The window that could not open has no button to send: it saves, with all it always said.
          desk !== null && request.screen !== 'did-not-open'
        )
        const id = randomUUID()
        shown = {
          id,
          name: reportFileName(facts.now, request.language),
          language: request.language,
          images,
          hasExtras: extras !== null,
          isEmpty: request.happened.trim() === '' && images.length === 0,
          kind: request.kind,
          screen: request.screen,
          said,
          start: request.happened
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
    return desk !== null
  })

  ipcMain.handle(
    POE2_REPORT_CHANNELS.send,
    async (event, edited: unknown): Promise<Poe2ReportSent> => {
      assertAppRenderer(event.sender)
      if (!desk) {
        return 'refused'
      }
      const report = isReportToSend(edited) ? shownAs(edited) : null
      if (!isReportToSend(edited) || !report || report.screen === 'did-not-open') {
        return 'expired'
      }
      if (report.isEmpty || edited.summary.trim() === '') {
        return 'empty'
      }
      // What the person took out of the text does not leave by another way.
      const ifSaid = (words: string | null): string | null =>
        words !== null && edited.summary.includes(words) ? words : null
      return desk.press({
        id: edited.number,
        text: edited.summary,
        extras: edited.extras,
        photos: report.images.map(bytesOf),
        about: {
          kind: report.kind,
          screen: ifSaid(report.said.screen) && report.screen,
          version: ifSaid(report.said.version),
          error: ifSaid(report.said.error)
        },
        start: report.start
      })
    }
  )

  // The app's own page, and never the desktop: no other window and no part of the game is in it.
  ipcMain.handle(POE2_REPORT_CHANNELS.photo, async (event): Promise<Uint8Array | null> => {
    assertAppRenderer(event.sender)
    try {
      const shot = await event.sender.capturePage()
      return shot.isEmpty() ? null : new Uint8Array(shot.toPNG())
    } catch {
      return null
    }
  })

  const handle = <T>(channel: string, answer: (raw: unknown) => T | Promise<T>): void =>
    ipcMain.handle(channel, (event, raw: unknown) => {
      assertAppRenderer(event.sender)
      return answer(raw)
    })
  handle(POE2_REPORT_CHANNELS.mine, (): Poe2MyReport[] | Promise<Poe2MyReport[]> =>
    desk ? desk.mine() : []
  )
  handle(POE2_REPORT_CHANNELS.look, (): Poe2MyReport[] | Promise<Poe2MyReport[]> =>
    desk ? desk.look() : []
  )
  handle(POE2_REPORT_CHANNELS.cancel, async (number): Promise<boolean> =>
    desk !== null && isReportNumber(number) ? desk.cancel(number) : false
  )
  let toOffer = crashedAt
  handle(POE2_REPORT_CHANNELS.closed, (): { at: number } | null =>
    toOffer === null ? null : { at: toOffer }
  )
  handle(POE2_REPORT_CHANNELS.closedTold, (): void => {
    toOffer = null
  })

  return {
    forget: async () => {
      shown = null
      return desk ? desk.forget() : shelf.clear().then(() => true)
    }
  }
}
