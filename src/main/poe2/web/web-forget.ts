import { webContents } from 'electron'
import { dropRunningRequests, forgetCopyAnswers, prepareWebSession } from './web-session'
import { isWebTab } from './web-tabs'

const PAGES_CLOSE_MS = 3000
const LOOK_AGAIN_MS = 50
/** For what was being written when the erasing began. */
const SETTLE_MS = 300
const ERASE_TIMES = 2

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** An open page would write its login again as it leaves. The window closes them; this waits. */
async function pagesClosed(): Promise<boolean> {
  const until = Date.now() + PAGES_CLOSE_MS
  while (webContents.getAllWebContents().some(isWebTab)) {
    if (Date.now() > until) {
      return false
    }
    await pause(LOOK_AGAIN_MS)
  }
  return true
}

/** Logs out of every site: cookies, what sites kept and their copies. Files in Downloads stay.
 *  False when something may still be there. */
export async function forgetSites(): Promise<boolean> {
  try {
    if (!(await pagesClosed())) {
      return false
    }
    const web = prepareWebSession()
    dropRunningRequests()
    forgetCopyAnswers()
    for (let turn = 0; turn < ERASE_TIMES; turn += 1) {
      await web.clearData()
      await web.clearAuthCache()
      await web.cookies.flushStore()
      await pause(SETTLE_MS)
      if ((await web.cookies.get({})).length === 0) {
        return true
      }
    }
    return false
  } catch (error) {
    console.error('[poe2] the sites were not all forgotten', error)
    return false
  }
}
