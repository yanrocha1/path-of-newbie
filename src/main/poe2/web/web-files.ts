import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { copyFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { app, shell, type DownloadItem, type WebContents } from 'electron'
import { siteName } from '../../../shared/poe2/web'
import { normalizeBrowserDownloadFilename } from '../../../shared/browser/downloads/browser-download-filename'
import { browserDownloadDestinationReservations } from '../../browser/downloads/browser-download-destination'
import { ask, forget, tellWindow, type Question } from './web-questions'

/** Files Windows runs, or that lead to one. */
const PROGRAM = new Set(
  (
    'ahk appinstaller application appref-ms appx appxbundle au3 bat chm cmd com cpl diagcab dll exe ' +
    'gadget hlp hta img inf iqy iso jar jnlp js jse library-ms lnk msc msi msix msixbundle msp mst ' +
    'msu ocx pif ps1 ps1xml psd1 psm1 py pyw pyz rdp reg scf scr sct search-ms searchconnector-ms ' +
    'settingcontent-ms sh shb slk sys theme themepack udl url vb vbe vbs vhd vhdx website ws wsc ' +
    // Office files that carry programs.
    'wsf wsh xbap xll docm dotm pptm potm ppam ppsm sldm xlam xlsm xltm'
  ).split(' ')
)

const MOVED_EVERY_MS = 400
/** A page cannot fill the screen with questions. */
const WAITING_LIMIT = 3
let waiting = 0

export function isProgram(name: string): boolean {
  // Windows drops dots and spaces from the end of a name.
  const ending = /\.([^.]+)$/.exec(name.replace(/[. ]+$/, ''))
  return ending !== null && PROGRAM.has(ending[1].toLowerCase())
}

/** Files wait here, under a name nothing opens, until the person says yes. */
export const waitingFolder = (): string => path.join(app.getPath('userData'), 'web-files')

/** Whatever waited when the app last closed was never accepted. */
export function emptyWaitingFolder(): void {
  rmSync(waitingFolder(), { recursive: true, force: true })
  mkdirSync(waitingFolder(), { recursive: true })
}

/** To Downloads, never over another file, and marked so Windows warns before opening it. */
async function saveInDownloads(waitingAt: string, name: string): Promise<string> {
  const { savePath, reservationKey } = browserDownloadDestinationReservations.reserve(name)
  try {
    await copyFile(waitingAt, savePath)
    if (process.platform === 'win32') {
      await writeFile(`${savePath}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n')
    }
    return savePath
  } finally {
    browserDownloadDestinationReservations.release(reservationKey)
  }
}

/** Every file waits for the person's yes. It is only saved, never opened. */
export function askAboutFile(event: Electron.Event, item: DownloadItem, page: WebContents): void {
  if (waiting >= WAITING_LIMIT) {
    event.preventDefault()
    return
  }
  waiting += 1
  const name = normalizeBrowserDownloadFilename(item.getFilename(), process.platform)
  const waitingAt = path.join(waitingFolder(), randomUUID())
  item.setSavePath(waitingAt)
  // Nothing of it comes before the yes: a page could fill the disk with the question on the screen.
  item.pause()

  let accepted = false
  let arrived = false
  let savedAt: string | null = null

  const end = (saved: boolean): void => {
    if (!accepted) {
      waiting -= 1
    }
    void rm(waitingAt, { force: true }).catch((error: unknown) =>
      console.error('[poe2] a refused file stayed behind', error)
    )
    if (!saved) {
      forget(id)
    }
    tellWindow({ kind: 'file-ended', id, saved })
  }
  const save = async (): Promise<void> => {
    try {
      savedAt = await saveInDownloads(waitingAt, name)
    } catch (error) {
      console.error('[poe2] the file was not saved in Downloads', error)
    }
    end(savedAt !== null)
  }
  const stop = (): void => {
    if (arrived) {
      end(false)
    } else {
      item.cancel()
    }
  }

  const question: Question = {
    page: page.id,
    onWithdrawn: stop,
    onAnswer: (answer) => {
      if (answer === 'show') {
        if (savedAt && existsSync(savedAt)) {
          shell.showItemInFolder(savedAt)
        }
      } else if (answer !== 'yes') {
        if (!(accepted && arrived)) {
          stop()
        }
      } else if (!accepted) {
        accepted = true
        waiting -= 1
        // From here the file no longer depends on the page.
        question.page = null
        tellWindow({ kind: 'file-moved', id, part: null })
        if (arrived) {
          void save()
        } else if (item.getState() === 'interrupted' && !item.canResume()) {
          item.cancel()
        } else {
          item.resume()
        }
      }
    }
  }
  const id = ask(question)

  let lastMoved = 0
  item.on('updated', (_event, state) => {
    if (state === 'interrupted') {
      // Electron waits for a resume here and never says "done": let the person know instead. Before
      // the yes nothing is lost: the site only got tired of waiting, and the yes asks it again.
      if (accepted) {
        item.cancel()
      }
      return
    }
    const now = Date.now()
    if (accepted && now - lastMoved > MOVED_EVERY_MS) {
      lastMoved = now
      const total = item.getTotalBytes()
      const part = total > 0 ? Math.min(1, item.getReceivedBytes() / total) : null
      tellWindow({ kind: 'file-moved', id, part })
    }
  })
  item.once('done', (_event, state) => {
    if (state !== 'completed') {
      end(false)
      return
    }
    arrived = true
    if (accepted) {
      void save()
    }
  })
  tellWindow({
    kind: 'wants-file',
    page: page.id,
    id,
    site: siteName(page.getURL()),
    name,
    program: isProgram(name)
  })
}
