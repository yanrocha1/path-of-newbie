import type { BrowserWindow, WebContents, WebPreferences } from 'electron'
import { isWebPage, tradePage, WEB_PARTITION } from '../../../shared/poe2/web'
import { forgetPresses, leaveForTrade, openedByPerson, pressedByPerson } from './trade-outside'
import { asksForPerson, forgetPersonCheck } from './web-person-check'
import { talkToWindow, tellWindow, withdrawQuestions } from './web-questions'
import { prepareWebSession } from './web-session'

/** Pages of the Browser tab. Orca's own browser stays out: its pages talk to the app and its agents
 *  can read and click them. These have no bridge at all, and no agent knows they exist. */

export function isWebTabPartition(partition: unknown): boolean {
  return partition === WEB_PARTITION
}

const webTabs = new WeakSet<WebContents>()

export function isWebTab(page: WebContents): boolean {
  return webTabs.has(page)
}

/** Drops everything the window asked for and sets what every page has. */
export function limitWebTab(preferences: WebPreferences): void {
  for (const key of Object.keys(preferences)) {
    // The page follows the size of the rest of the app.
    if (key !== 'zoomFactor') {
      Reflect.deleteProperty(preferences, key)
    }
  }
  Object.assign(preferences, {
    partition: WEB_PARTITION,
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    nodeIntegrationInSubFrames: false,
    nodeIntegrationInWorker: false,
    webviewTag: false,
    webSecurity: true,
    allowRunningInsecureContent: false,
    navigateOnDragDrop: false,
    plugins: false,
    // Its dictionaries come from Google.
    spellcheck: false,
    // A page's own alert would stop the whole app.
    disableDialogs: true,
    autoplayPolicy: 'user-gesture-required',
    disableHtmlFullscreenWindowResize: true,
    enableBlinkFeatures: '',
    // Windows' own windows to pick a folder or save a file, one of which leaves an empty file behind.
    // Downloads still come, by the app's question.
    disableBlinkFeatures: 'FileSystemAccessLocal'
  } satisfies WebPreferences & Record<string, unknown>)
}

const CTRL_KEYS = /^[fltwr1-9,]$/
const PLAIN_KEYS: ReadonlySet<string> = new Set(['Escape', 'F5'])
/** What presses a link or a button. Typing is not a press. */
const PRESSING_KEYS: ReadonlySet<string> = new Set(['Enter', ' '])
const ALT_KEYS: ReadonlySet<string> = new Set(['ArrowLeft', 'ArrowRight'])

/** The app's keys keep working while the page has the keyboard. Nothing else typed is passed on. */
function appKey(input: Electron.Input): { key: string; ctrl: boolean; alt: boolean } | null {
  const { control: ctrl, alt, shift, meta } = input
  if (input.type !== 'keyDown' || shift || meta) {
    return null
  }
  const key = input.key.length === 1 ? input.key.toLowerCase() : input.key
  const known = ctrl ? !alt && CTRL_KEYS.test(key) : alt ? ALT_KEYS.has(key) : PLAIN_KEYS.has(key)
  return known ? { key, ctrl, alt } : null
}

function watchWebTab(page: WebContents): void {
  const { id } = page
  openedByPerson(id)
  // No page opens a window. The person chooses whether the address opens in another tab.
  page.setWindowOpenHandler(({ url }) => {
    const trade = tradePage(url)
    if (trade) {
      leaveForTrade(id, trade)
    } else if (isWebPage(url)) {
      tellWindow({ kind: 'wants-page', page: id, url })
    }
    return { action: 'deny' }
  })
  page.on('will-frame-navigate', (event) => {
    const inPage = event.isMainFrame ? /^about:blank$/ : /^(?:about|blob|data):/
    if (!isWebPage(event.url) && !inPage.test(event.url)) {
      event.preventDefault()
      if (event.isMainFrame) {
        tellWindow({ kind: 'way-refused', page: id })
      }
    }
  })
  page.on('will-redirect', (event) => {
    if (!isWebPage(event.url)) {
      event.preventDefault()
      if (event.isMainFrame) {
        tellWindow({ kind: 'way-refused', page: id })
      }
    }
  })
  // "Are you sure you want to leave?" would hold the person on the page.
  page.on('will-prevent-unload', (event) => event.preventDefault())
  // Never hand a site a certificate kept in Windows.
  page.on('select-client-certificate', (event, _url, _list, callback) => {
    event.preventDefault()
    // Electron takes "no certificate" as no argument; its types leave that out for a page.
    const sendNone = callback as () => void
    sendNone()
  })
  page.on('did-start-navigation', (event) => {
    if (event.isMainFrame && !event.isSameDocument) {
      withdrawQuestions(id)
    }
  })
  page.on('did-navigate', (_event, _url, status) => {
    const person = asksForPerson(id)
    if (status >= 400 || person) {
      tellWindow({ kind: 'site-refused', page: id, status, person })
    }
  })
  const pressed = (): void => {
    pressedByPerson(id)
    tellWindow({ kind: 'pressed', page: id })
  }
  page.on('before-mouse-event', (_event, { type }) => {
    if (type === 'mouseDown') {
      pressed()
    }
  })
  page.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && PRESSING_KEYS.has(input.key)) {
      pressed()
    }
    const key = appKey(input)
    if (key) {
      // Escape also closes things inside the page.
      if (key.key !== 'Escape') {
        event.preventDefault()
      }
      tellWindow({ kind: 'key', ...key })
    }
  })
  page.once('destroyed', () => {
    withdrawQuestions(id)
    forgetPresses(id)
    forgetPersonCheck(id)
  })
}

/** Call before Orca's own webview rules: in this app no other embedded page may exist. */
export function installWebTabs(window: BrowserWindow): void {
  const host = window.webContents
  talkToWindow(host)
  host.on('will-attach-webview', (event, preferences, params) => {
    if (!isWebTabPartition(preferences.partition) || !isWebPage(params.src)) {
      event.preventDefault()
      return
    }
    limitWebTab(preferences)
    delete params.preload
    prepareWebSession()
  })
  host.on('did-attach-webview', (_event, page) => {
    webTabs.add(page)
    page.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
    watchWebTab(page)
  })
}
