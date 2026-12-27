import { randomUUID } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import type { DownloadItem, WebContents } from 'electron'
import { siteName } from '../../../shared/poe2/web'
import { isPoe2BuildError } from '../../../shared/poe2/build'
import { MAX_PLANNER_FILE_BYTES } from '../build/build-limits'
import { buildsInZip, isZipFile, MAX_BUILD_ZIP_BYTES } from '../build/build-zip'
import { guideOfPage } from '../build/part-files'
import { pressedLately } from './trade-outside'
import { waitingFolder } from './web-files'

/** A file of the game's planner that a site gave after the person pressed its button. */
export type BuildFromPage = {
  readonly fileName: string
  readonly text: string
  readonly site: string
  /** The page, which every phase of a guide has the same. */
  readonly guide: string
}
/** The guides whose zip can only be of builds. Any other zip is a download like the rest. */
const ZIP_SITES = /(?:^|\.)(?:maxroll\.gg|mobalytics\.gg)$/

type Take = {
  readonly arrived: (build: BuildFromPage) => void
  /** It began and did not come whole, or is more than any build. */
  readonly failed: (why: 'too-large' | 'site-unreachable' | 'bad-file') => void
}

let take: Take | null = null

/** Who keeps the builds says it here, once. */
export function giveBuildFilesTo(taker: Take): void {
  take = taker
}

/** The person's press on a guide's export button is their yes: the build comes straight in, and no
 *  file is left for them to look for. Any other download, and one no press began, stays with the
 *  app's question. Only what the site handed over is read: never the page. */
export function takeBuildFile(item: DownloadItem, page: WebContents): boolean {
  const name = item.getFilename()
  const guide = guideOfPage(page.getURL())
  const isZip = isZipFile(name) && ZIP_SITES.test(guide.split('/')[0] ?? '')
  if (!take || !(isZip || /^[^\\/]+\.build$/i.test(name)) || !pressedLately(page.id)) {
    return false
  }
  const { arrived, failed } = take
  const waitingAt = path.join(waitingFolder(), randomUUID())
  const site = siteName(page.getURL())
  item.setSavePath(waitingAt)
  const most = isZip ? MAX_BUILD_ZIP_BYTES : MAX_PLANNER_FILE_BYTES
  let isTooLarge = false
  const weigh = (): void => {
    if (Math.max(item.getTotalBytes(), item.getReceivedBytes()) > most) {
      isTooLarge = true
      item.cancel()
    }
  }
  item.on('updated', (_event, state) => {
    if (state === 'interrupted') {
      item.cancel()
    } else {
      weigh()
    }
  })
  item.once('done', (_event, state) => {
    const read = async (): Promise<void> => {
      try {
        if (state !== 'completed') {
          failed(isTooLarge ? 'too-large' : 'site-unreachable')
          return
        }
        const bytes = await readFile(waitingAt)
        if (bytes.byteLength > most) {
          failed('too-large')
          return
        }
        const { files, left } = isZip
          ? buildsInZip(bytes)
          : { files: [{ fileName: name, text: bytes.toString('utf8') }], left: 0 }
        files.forEach((file) => arrived({ ...file, site, guide }))
        if (left > 0) {
          failed('bad-file')
        }
      } catch (error) {
        if (isPoe2BuildError(error)) {
          failed('bad-file')
          return
        }
        console.error('[poe2] the build a page gave was not read', error)
        failed('site-unreachable')
      } finally {
        await rm(waitingAt, { force: true }).catch(() => undefined)
      }
    }
    void read()
  })
  weigh()
  return true
}
