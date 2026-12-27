import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import type { BrowserWindow, WebPreferences } from 'electron'

vi.mock('./web-session', () => ({ prepareWebSession: vi.fn() }))
const outside = vi.hoisted(() => vi.fn(async (_url: string) => undefined))
vi.mock('../sign-in/open-in-browser', () => ({ openInBrowser: outside }))

const { installWebTabs, isWebTab, limitWebTab } = await import('./web-tabs')
const { readPersonCheck } = await import('./web-person-check')
const { WEB_PARTITION } = await import('../../../shared/poe2/web')

type Sent = { kind: string; [field: string]: unknown }

class FakeContents extends EventEmitter {
  id = 7
  sent: Sent[] = []
  openWindow: ((details: { url: string }) => unknown) | null = null
  isDestroyed = (): boolean => false
  send = (_channel: string, event: Sent): void => void this.sent.push(event)
  setWebRTCIPHandlingPolicy = vi.fn()
  setWindowOpenHandler = (handler: (details: { url: string }) => unknown): void => {
    this.openWindow = handler
  }
}

const stoppable = (extra: object = {}): { preventDefault: () => void; stopped: boolean } => {
  const event = { stopped: false, preventDefault: () => void (event.stopped = true), ...extra }
  return event
}

let host: FakeContents
let page: FakeContents

beforeEach(() => {
  host = new FakeContents()
  page = new FakeContents()
  installWebTabs({ webContents: host } as unknown as BrowserWindow)
})

function attach(partition: string, src: string): { stopped: boolean; preferences: WebPreferences } {
  const event = stoppable()
  const preferences: WebPreferences = { partition, preload: 'C:/bridge.js', nodeIntegration: true }
  host.emit('will-attach-webview', event, preferences, { src, preload: 'C:/bridge.js' })
  return { stopped: event.stopped, preferences }
}

describe('pages of the Browser tab', () => {
  it('opens a web page with no bridge to the app', () => {
    const { stopped, preferences } = attach(WEB_PARTITION, 'https://pathofexile2.com/')
    expect(stopped).toBe(false)
    expect(preferences).toMatchObject({
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      partition: WEB_PARTITION
    })
    expect(preferences).not.toHaveProperty('preload')
  })

  it('gives no page the windows of Windows that pick folders and save files', () => {
    const { preferences } = attach(WEB_PARTITION, 'https://pathofexile2.com/')
    expect(preferences.disableBlinkFeatures).toBe('FileSystemAccessLocal')
  })

  it('does not let a call between pages show the addresses of the home', () => {
    host.emit('did-attach-webview', {}, page)
    expect(page.setWebRTCIPHandlingPolicy).toHaveBeenCalledWith('disable_non_proxied_udp')
  })

  it('drops what the window asked for, whatever its name', () => {
    const preferences = {
      preload: 'x',
      preloadURL: 'file:///x',
      additionalArguments: ['--a'],
      zoomFactor: 1.2
    } as WebPreferences
    limitWebTab(preferences)
    expect(preferences.zoomFactor).toBe(1.2)
    for (const name of ['preload', 'preloadURL', 'additionalArguments']) {
      expect(preferences).not.toHaveProperty(name)
    }
  })

  it('tells a site that wants a person from one that failed, and says nothing of a good page', () => {
    host.emit('did-attach-webview', {}, page)
    const opened = (status: number, headers: Record<string, string[]>): Sent[] => {
      host.sent = []
      readPersonCheck(page.id, headers)
      page.emit('did-navigate', {}, 'https://a.example/', status)
      return host.sent
    }
    const told = { kind: 'site-refused', page: 7 }
    expect(opened(403, { 'cf-mitigated': ['challenge'] })).toEqual([
      { ...told, status: 403, person: true }
    ])
    expect(opened(403, {})).toEqual([{ ...told, status: 403, person: false }])
    expect(opened(200, {})).toEqual([])
  })

  it.each([
    ['persist:orca-browser', 'https://pathofexile2.com/'],
    ['', 'https://pathofexile2.com/'],
    [WEB_PARTITION, 'file:///C:/Windows/win.ini'],
    [WEB_PARTITION, 'http://127.0.0.1:6768/'],
    [WEB_PARTITION, 'orca://pair'],
    [WEB_PARTITION, 'data:text/html,x'],
    [WEB_PARTITION, '']
  ])('refuses to attach %j with %j', (partition, src) => {
    expect(attach(partition, src).stopped).toBe(true)
  })

  it('never opens a window, and asks only about web addresses', () => {
    host.emit('did-attach-webview', {}, page)
    expect(isWebTab(page as never)).toBe(true)
    expect(page.openWindow?.({ url: 'https://a.com/' })).toEqual({ action: 'deny' })
    expect(page.openWindow?.({ url: 'http://192.168.0.1/' })).toEqual({ action: 'deny' })
    expect(host.sent).toEqual([{ kind: 'wants-page', page: 7, url: 'https://a.com/' }])
  })

  it('leads a new window of the trade site to the own browser, once for each press', () => {
    host.emit('did-attach-webview', {}, page)
    const wants = (url: string): unknown => page.openWindow?.({ url })
    const trade = (at: number): string => `https://www.pathofexile.com/trade2/search/${at}`
    page.emit('before-mouse-event', {}, { type: 'mouseDown' })
    for (const at of [1, 2, 3]) {
      expect(wants(trade(at))).toEqual({ action: 'deny' })
    }
    expect(outside.mock.calls).toEqual([[trade(1)]])
    // Typing and moving over the page are not a press.
    page.emit('before-mouse-event', {}, { type: 'mouseMove' })
    const typed = { type: 'keyDown', key: 'a', control: false, alt: false }
    page.emit('before-input-event', stoppable(), typed)
    wants(trade(4))
    expect(outside).toHaveBeenCalledOnce()
    expect(host.sent.map(({ kind }) => kind)).toEqual([
      'pressed',
      'trade-outside',
      ...Array<string>(3).fill('wants-page')
    ])
    page.emit('before-input-event', stoppable(), { ...typed, key: 'Enter' })
    wants(trade(5))
    expect(outside).toHaveBeenLastCalledWith(trade(5))
  })

  it('stops links to files, programs and this computer', () => {
    host.emit('did-attach-webview', {}, page)
    const goes = (url: string, isMainFrame = true): boolean => {
      const event = stoppable({ url, isMainFrame })
      page.emit('will-frame-navigate', event)
      return !event.stopped
    }
    expect(goes('https://a.com/')).toBe(true)
    expect(goes('about:srcdoc', false)).toBe(true)
    for (const url of [
      'file:///C:/a',
      'orca://x',
      'steam://run/1',
      'http://localhost/',
      'data:x'
    ]) {
      expect(goes(url)).toBe(false)
    }
  })

  it('passes on the keys of the app and nothing else that is typed', () => {
    host.emit('did-attach-webview', {}, page)
    const press = (key: string, control = false): void => {
      const input = { type: 'keyDown', key, control, alt: false, shift: false, meta: false }
      page.emit('before-input-event', stoppable(), input)
    }
    for (const key of ['s', 'e', 'n', 'h', 'a', '1', 'Enter', 'Tab']) {
      press(key)
    }
    press('v', true)
    // Enter presses a link or a button: that is told, never the key.
    expect(host.sent).toEqual([{ kind: 'pressed', page: 7 }])
    press('F', true)
    expect(host.sent.slice(1)).toEqual([{ kind: 'key', key: 'f', ctrl: true, alt: false }])
  })
})
