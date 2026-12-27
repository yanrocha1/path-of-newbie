import type { WebEvent } from '../../../../shared/poe2/web'
import { beginPage, closeTab, patchTab, pressPage, useBrowser, type WebTab } from './browser-store'
import { troubleOf } from './page-trouble'

/** The page of each tab, for the buttons that move it. */
const views = new Map<number, Electron.WebviewTag>()
/** Tabs opening an address whose name nobody knows. */
const lostNames = new Set<number>()
/** Tabs whose page failed: under our words there is only Chromium's empty error page. */
const failedPages = new Set<number>()

/** Runs on a tab's page. A page that is opening or closing throws, and then there is nothing to do. */
export function withView<T>(id: number, act: (view: Electron.WebviewTag) => T): T | null {
  const view = views.get(id)
  if (!view) {
    return null
  }
  try {
    return act(view)
  } catch {
    return null
  }
}

export function tabOfPage(page: number): WebTab | null {
  return (
    useBrowser
      .getState()
      .tabs.find((tab) => withView(tab.id, (view) => view.getWebContentsId()) === page) ?? null
  )
}

/** Main lets a page lead to the person's own browser only when they moved it. Call it before. */
function pressed(id: number): void {
  pressPage(id)
  const page = withView(id, (view) => view.getWebContentsId())
  if (page !== null) {
    window.api.poe2Web
      .pressed(page)
      .catch((error: unknown) => console.error('[poe2] the press was not told', error))
  }
}

export function goBack(id: number): void {
  pressed(id)
  withView(id, (view) => view.goBack())
}

export function goForward(id: number): void {
  pressed(id)
  withView(id, (view) => view.goForward())
}

export function goTo(id: number, url: string): void {
  pressed(id)
  patchTab(id, { address: url, trouble: null, refusedWith: null, loading: true })
  // The page's own events tell how it went; the promise only repeats them.
  withView(id, (view) => view.loadURL(url).catch(() => undefined))
}

export function reloadPage(id: number): void {
  pressed(id)
  withView(id, (view) => view.reload())
}

/** After a trouble there may be no page to reload, so the address opens again. */
export function reload(tab: WebTab): void {
  if (tab.trouble) {
    goTo(tab.id, tab.address)
  } else {
    reloadPage(tab.id)
  }
}

/** Keeps the tab's words and buttons as its page is. */
export function watchView(id: number, view: Electron.WebviewTag): () => void {
  views.set(id, view)
  const listeners = new AbortController()
  const on = <K extends keyof ViewEvents>(name: K, run: (event: ViewEvents[K]) => void): void => {
    const element: HTMLElement = view
    element.addEventListener(name, run as unknown as EventListener, { signal: listeners.signal })
  }
  const moved = (address: string): void =>
    patchTab(id, {
      address,
      canBack: withView(id, (page) => page.canGoBack()) ?? false,
      canForward: withView(id, (page) => page.canGoForward()) ?? false
    })

  on('did-start-loading', () => patchTab(id, { loading: true }))
  // An address that answered with a file, or with nothing, leaves the page before it on the screen:
  // the bar goes back to that page's own address.
  on('did-stop-loading', () => {
    const shown = withView(id, (page) => page.getURL())
    const failed = useBrowser.getState().tabs.find((tab) => tab.id === id)?.trouble
    const known = shown && shown !== 'about:blank' && !failed
    patchTab(id, known ? { loading: false, address: shown } : { loading: false })
  })
  on('did-start-navigation', (event) => {
    if (event.isMainFrame && !event.isInPlace) {
      lostNames.delete(id)
      beginPage(id)
    }
  })
  on('did-navigate', (event) => {
    failedPages.delete(id)
    moved(event.url)
  })
  on('did-navigate-in-page', (event) => {
    if (event.isMainFrame) {
      moved(event.url)
    }
  })
  on('page-title-updated', (event) => patchTab(id, { title: event.title }))
  on('did-fail-load', (event) => {
    const trouble = event.isMainFrame
      ? troubleOf(event.errorCode, navigator.onLine, lostNames.has(id))
      : null
    if (trouble) {
      failedPages.add(id)
      patchTab(id, { trouble, loading: false, address: event.validatedURL, title: '' })
    }
  })
  on('render-process-gone', () => patchTab(id, { trouble: 'crashed', loading: false }))
  return () => {
    listeners.abort()
    lostNames.delete(id)
    failedPages.delete(id)
    views.delete(id)
  }
}

type ViewEvents = {
  'did-start-loading': Event
  'did-stop-loading': Event
  'did-start-navigation': Electron.DidStartNavigationEvent
  'did-navigate': Electron.DidNavigateEvent
  'did-navigate-in-page': Electron.DidNavigateInPageEvent
  'page-title-updated': Electron.PageTitleUpdatedEvent
  'did-fail-load': Electron.DidFailLoadEvent
  'render-process-gone': Event
}

/** The page stays where it was and the app says why. One that never opened has only the reason, and
 *  leaves no empty tab behind when what it opened is in the person's own browser. */
export function refuseWay(tab: WebTab | null, refused: 'internal' | 'trade' = 'internal'): void {
  if (!tab) {
    return
  }
  const address = withView(tab.id, (view) => view.getURL())
  const { active, beside } = useBrowser.getState()
  const shown = tab.id === active || tab.id === beside
  if (address && address !== 'about:blank' && !failedPages.has(tab.id)) {
    patchTab(tab.id, { address, loading: false })
  } else if (refused === 'trade') {
    closeTab(tab.id)
  } else {
    patchTab(tab.id, { trouble: 'internal', loading: false })
    return
  }
  if (shown) {
    useBrowser.setState({ refused })
  }
}

/** The page is about to fail, and this is why. */
export function loseWay(tab: WebTab | null): void {
  if (tab) {
    lostNames.add(tab.id)
  }
}

/** The app's keys, pressed inside a page, act as if pressed in the app. */
export function pressInApp(event: Extract<WebEvent, { kind: 'key' }>): void {
  window.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: event.key,
      ctrlKey: event.ctrl,
      altKey: event.alt,
      cancelable: true
    })
  )
}
