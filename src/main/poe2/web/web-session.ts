import { session, type Session } from 'electron'
import { isWebRequest, siteName, tradePage, WEB_PARTITION } from '../../../shared/poe2/web'
import { getBrowserProcessUserAgentIdentity } from '../../browser/identity/browser-process-user-agent'
import { begunByPerson, leaveForTrade } from './trade-outside'
import { takeBuildFile } from './web-build-files'
import { keepCookiesSoon } from './web-cookies-kept'
import { askAboutFile, emptyWaitingFolder } from './web-files'
import { readPersonCheck } from './web-person-check'
import { ask, forget, tellWindow } from './web-questions'
import { findWay, openWayOut, type FindAddresses, type WayOut } from './web-way-out'

/** The one thing a page may ask for. Trade sites use it on their "copy message" buttons. */
const ASKABLE = 'clipboard-sanitized-write'
/** Inside the page's own memory: nothing leaves the page to read them. */
const IN_PAGE = /^(?:data|blob|about):/

let prepared: Session | null = null
/** Sites the person let copy, until the app closes. */
const mayCopy = new Set<string>()

/** What shows a site: a tab's page, or a frame inside one. */
const SHOWS_A_SITE = /^(?:mainFrame|subFrame|object)$/

/** Nothing listens here. While the way out is down the pages point at it, never at the network. */
const NO_WAY_PORT = 1

/** How often a site may ask to copy without a yes, until the app closes. */
const COPY_ASKS = 3
const copyAsks = new Map<string, number>()
/** Pages with a question about copying on the screen. */
const askingToCopy = new Set<number>()

/** Sent with every page, so nothing in the site is touched. A page may do what pages do, but not
 *  open Windows' print window or a message box, nor float a video over the app or the game. */
const PAGE_RULES: Readonly<Record<string, string>> = {
  'content-security-policy': `sandbox ${[
    'downloads',
    'forms',
    'pointer-lock',
    'popups',
    'popups-to-escape-sandbox',
    'same-origin',
    'scripts',
    'storage-access-by-user-activation',
    'top-navigation'
  ]
    .map((allowed) => `allow-${allowed}`)
    .join(' ')}`,
  'permissions-policy': 'picture-in-picture=()'
}

/** Requests are numbered as they begin. */
let lastRequest = 0
let forgottenUpTo = 0

/** An answer still on its way is thrown away when it arrives, or it would bring a login back. What is
 *  already arriving, such as a file being saved, goes on. */
export function dropRunningRequests(): void {
  forgottenUpTo = lastRequest
}

/** Our rules beside the site's own. The strictest of each wins. */
export function withPageRules(
  headers: Readonly<Record<string, string[]>> | undefined
): Record<string, string[]> {
  const all = { ...headers }
  for (const [name, rule] of Object.entries(PAGE_RULES)) {
    const known = Object.keys(all).find((key) => key.toLowerCase() === name) ?? name
    all[known] = [...(all[known] ?? []), rule]
  }
  return all
}

/** What the person allowed until now asks again. */
export function forgetCopyAnswers(): void {
  mayCopy.clear()
  copyAsks.clear()
}

function originOf(address: string): string {
  try {
    return new URL(address).origin
  } catch {
    return ''
  }
}

function askToCopy(
  page: Electron.WebContents,
  origin: string,
  reply: (yes: boolean) => void
): void {
  if (mayCopy.has(origin)) {
    reply(true)
    return
  }
  const asks = copyAsks.get(origin) ?? 0
  if (askingToCopy.has(page.id) || asks >= COPY_ASKS) {
    reply(false)
    return
  }
  copyAsks.set(origin, asks + 1)
  askingToCopy.add(page.id)
  const id = ask({
    page: page.id,
    onWithdrawn: () => {
      askingToCopy.delete(page.id)
      reply(false)
    },
    onAnswer: (answer) => {
      forget(id)
      askingToCopy.delete(page.id)
      if (answer === 'yes') {
        mayCopy.add(origin)
      }
      reply(answer === 'yes')
    }
  })
  tellWindow({ kind: 'wants-copy', page: page.id, id, site: siteName(origin) })
}

/** The rules of every page, set once and before the first one opens. */
export function prepareWebSession(): Session {
  if (prepared) {
    return prepared
  }
  const web = session.fromPartition(WEB_PARTITION)
  prepared = web
  web.setUserAgent(getBrowserProcessUserAgentIdentity().userAgent)
  keepCookiesSoon(web.cookies)

  const find: FindAddresses = async (host) =>
    (await web.resolveHost(host)).endpoints.map((endpoint) => endpoint.address)
  // Nothing goes out before the way is there, and nothing ever goes around it.
  let way: WayOut | null = null
  let opening: Promise<void> | null = null
  const openWay = async (): Promise<void> => {
    const next = await openWayOut(find).catch((error: unknown) => {
      console.error('[poe2] the pages have no way out', error)
      return null
    })
    await web.setProxy({
      mode: 'fixed_servers',
      proxyRules: `socks5://127.0.0.1:${next?.port ?? NO_WAY_PORT}`,
      proxyBypassRules: '<-loopback>'
    })
    way = next
  }
  /** If it falls, or did not open, the next request opens it again. */
  const wayOpen = (): Promise<void> => {
    if (way?.isOpen()) {
      return Promise.resolve()
    }
    opening ??= openWay().finally(() => (opening = null))
    return opening
  }
  wayOpen().catch((error: unknown) => console.error('[poe2] the pages stay closed', error))

  /** The way out decides. This look only lets the app tell the person why a page did not open. */
  const closedTo = async (address: string): Promise<'inside' | 'lost' | null> => {
    const found = await findWay(new URL(address).hostname.replace(/^\[|\]$/g, ''), find)
    return 'closed' in found ? found.closed : null
  }
  web.webRequest.onBeforeRequest((details, callback) => {
    lastRequest = Math.max(lastRequest, details.id)
    if (IN_PAGE.test(details.url)) {
      callback({})
      return
    }
    const page = details.resourceType === 'mainFrame' ? details.webContentsId : undefined
    const pressed = page !== undefined && begunByPerson(page, details.id)
    // Every way to a page passes here: written, a link, a redirect, back. Nothing is asked of the site.
    const trade = SHOWS_A_SITE.test(details.resourceType) ? tradePage(details.url) : null
    if (trade) {
      callback({ cancel: true })
      if (page !== undefined) {
        leaveForTrade(page, trade, pressed)
      }
      return
    }
    // Chromium drops the page without a word, so the person would see nothing happen.
    const refuse = (): void => {
      callback({ cancel: true })
      if (page !== undefined) {
        tellWindow({ kind: 'way-refused', page })
      }
    }
    if (!isWebRequest(details.url)) {
      refuse()
    } else if (way?.isOpen() && !page) {
      callback({})
    } else {
      wayOpen()
        .then(() => (page === undefined ? null : closedTo(details.url)))
        .then(
          (why) => {
            if (why === 'inside') {
              refuse()
              return
            }
            // The way out refuses it too. Chromium gives a lost name and a silent site one number.
            if (why === 'lost' && page !== undefined) {
              tellWindow({ kind: 'way-lost', page })
            }
            callback({})
          },
          () => callback({ cancel: true })
        )
    }
  })
  web.webRequest.onHeadersReceived((details, callback) => {
    if (details.resourceType === 'mainFrame' && details.webContentsId !== undefined) {
      readPersonCheck(details.webContentsId, details.responseHeaders)
    }
    if (details.id <= forgottenUpTo) {
      callback({ cancel: true })
    } else if (details.resourceType === 'mainFrame' || details.resourceType === 'subFrame') {
      callback({ responseHeaders: withPageRules(details.responseHeaders) })
    } else {
      callback({})
    }
  })
  // A site's background program could answer for the site, without our rules, and outlive its page.
  web.webRequest.onBeforeSendHeaders(
    { urls: ['<all_urls>'], types: ['script'] },
    ({ requestHeaders }, callback) =>
      callback(
        Object.keys(requestHeaders).some((name) => /^service-worker$/i.test(name))
          ? { cancel: true }
          : { requestHeaders }
      )
  )
  web
    .clearStorageData({ storages: ['serviceworkers'] })
    .catch((error: unknown) => console.error('[poe2] old background programs stayed', error))
  // Files of this computer have no page to go to, whatever asked for them.
  web.protocol.handle('file', () => new Response(null, { status: 403 }))

  web.setPermissionRequestHandler((page, permission, callback, details) => {
    const origin = originOf(details.requestingUrl)
    if (permission === ASKABLE && details.isMainFrame && origin) {
      askToCopy(page, origin, callback)
    } else {
      callback(false)
    }
  })
  web.setPermissionCheckHandler(
    (_page, permission, origin) => permission === ASKABLE && mayCopy.has(originOf(origin))
  )
  web.setDevicePermissionHandler(() => false)
  web.setDisplayMediaRequestHandler((_request, callback) => callback({}))
  web.on('file-system-access-restricted', (_event, _details, callback) => callback('deny'))
  emptyWaitingFolder()
  web.on('will-download', (event, item, page) => {
    if (!takeBuildFile(item, page)) {
      askAboutFile(event, item, page)
    }
  })
  return web
}
