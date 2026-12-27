import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Rule = (details: Record<string, unknown>, callback: (answer: unknown) => void) => void
type Permission = (
  page: { id: number },
  name: string,
  callback: (yes: boolean) => void,
  details: object
) => void

const rules: Record<string, Rule> = {}
const keep =
  (name: string) =>
  (...args: unknown[]): void =>
    void (rules[name] = args.at(-1) as Rule)
let permission: Permission
let letProxyIn: () => void
const web = {
  setUserAgent: vi.fn(),
  cookies: { on: vi.fn(), flushStore: vi.fn(async () => undefined) },
  setProxy: vi.fn((_config: { proxyRules: string; proxyBypassRules: string }) => {
    return new Promise<void>((resolve) => (letProxyIn = resolve))
  }),
  resolveHost: vi.fn(async (_host: string) => ({ endpoints: [{ address: '203.0.113.5' }] })),
  clearStorageData: vi.fn(async () => undefined),
  webRequest: {
    onBeforeRequest: keep('request'),
    onHeadersReceived: keep('answer'),
    onBeforeSendHeaders: keep('send')
  },
  protocol: { handle: vi.fn() },
  setPermissionRequestHandler: (handler: Permission) => void (permission = handler),
  setPermissionCheckHandler: vi.fn(),
  setDevicePermissionHandler: vi.fn(),
  setDisplayMediaRequestHandler: vi.fn(),
  on: vi.fn()
}
vi.mock('electron', () => ({ session: { fromPartition: () => web } }))
vi.mock('../../browser/identity/browser-process-user-agent', () => ({
  getBrowserProcessUserAgentIdentity: () => ({ userAgent: 'x' })
}))
/** How each opening of the way went: a port, or a failure. `fall` closes the last one. */
let fall: () => void
let ports: (number | Error)[] = [4000]
vi.mock('./web-way-out', async (original) => ({
  ...(await original<object>()),
  openWayOut: async () => {
    const port = ports.length > 1 ? ports.shift() : ports[0]
    if (port instanceof Error) {
      throw port
    }
    let listening = true
    fall = () => (listening = false)
    return { port, isOpen: () => listening }
  }
}))
const outside = vi.hoisted(() => vi.fn(async (_url: string) => undefined))
vi.mock('../sign-in/open-in-browser', () => ({ openInBrowser: outside }))
vi.mock('./web-files', () => ({ askAboutFile: vi.fn(), emptyWaitingFolder: vi.fn() }))

const { dropRunningRequests, prepareWebSession } = await import('./web-session')
const { forgetPresses, openedByPerson, pressedByPerson } = await import('./trade-outside')
const { answerQuestion, talkToWindow } = await import('./web-questions')
prepareWebSession()

type Sent = { kind: string; id: string }
let sent: Sent[] = []
beforeEach(() => {
  sent = []
  talkToWindow({ isDestroyed: () => false, send: (_: string, e: Sent) => sent.push(e) } as never)
})

const run = (rule: string, details: object): Promise<Record<string, unknown>> =>
  new Promise((resolve) => rules[rule]?.(details as never, resolve as never))
const isOpen = async (url: string, resourceType = 'xhr'): Promise<boolean> =>
  !(await run('request', { id: 1, url, resourceType, webContentsId: 3 })).cancel

it('lets nothing out before the checked way is in place, and leaves no way around it', async () => {
  let answered = false
  const asked = isOpen('https://site.com/a').finally(() => (answered = true))
  await vi.waitFor(() => expect(web.setProxy).toHaveBeenCalled())
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(answered).toBe(false)
  letProxyIn()
  expect(await asked).toBe(true)
  const { proxyRules, proxyBypassRules } = web.setProxy.mock.calls[0][0]
  expect(proxyRules).toBe('socks5://127.0.0.1:4000')
  expect(proxyBypassRules).toBe('<-loopback>')
})

it('opens the way again when it falls, and never goes around it', async () => {
  web.setProxy.mockClear()
  web.setProxy.mockImplementation(async () => undefined)
  ports = [new Error('no port'), 4001]
  fall()
  const rules = (): string[] => web.setProxy.mock.calls.map(([config]) => config.proxyRules)
  // It did not open: the request goes on to a port where nothing listens, and fails there.
  expect(await isOpen('https://site.com/a')).toBe(true)
  expect(rules()).toEqual(['socks5://127.0.0.1:1'])
  // Trying again opens it, once for all who wait.
  await Promise.all([isOpen('https://site.com/a'), isOpen('https://site.com/b')])
  expect(rules()).toEqual(['socks5://127.0.0.1:1', 'socks5://127.0.0.1:4001'])
  expect(await isOpen('https://site.com/c')).toBe(true)
  expect(rules()).toHaveLength(2)
})

it('refuses inner addresses, and says so when they were the page', async () => {
  expect(await isOpen('ws://192.168.50.1/')).toBe(false)
  expect(sent).toEqual([])
  web.resolveHost.mockResolvedValueOnce({ endpoints: [{ address: '192.168.50.1' }] })
  expect(await isOpen('https://armadilha.com/', 'mainFrame')).toBe(false)
  expect(sent).toEqual([{ kind: 'way-refused', page: 3 }])
})

it('says when a page has a name nobody knows, and leaves the refusal to the way out', async () => {
  web.resolveHost.mockRejectedValueOnce(new Error('net::ERR_NAME_NOT_RESOLVED'))
  expect(await isOpen('https://nao-existe.com/', 'mainFrame')).toBe(true)
  expect(sent).toEqual([{ kind: 'way-lost', page: 3 }])
})

it('does not let a page print, open message boxes or float a video, and keeps the site’s rules', async () => {
  const { responseHeaders } = (await run('answer', {
    resourceType: 'mainFrame',
    responseHeaders: { 'Content-Security-Policy': ["default-src 'self'"], 'x-a': ['1'] }
  })) as { responseHeaders: Record<string, string[]> }
  const [own, ours] = responseHeaders['Content-Security-Policy']
  expect(own).toBe("default-src 'self'")
  expect(ours).toMatch(/^sandbox /)
  expect(ours).not.toContain('allow-modals')
  // What logins need.
  for (const allowed of ['same-origin', 'scripts', 'forms', 'top-navigation', 'popups']) {
    expect(ours).toContain(`allow-${allowed}`)
  }
  expect(responseHeaders['permissions-policy']).toEqual(['picture-in-picture=()'])
  expect(responseHeaders['x-a']).toEqual(['1'])
})

it('throws away the answer of a request from before the sites were forgotten', async () => {
  const cookie = { responseHeaders: { 'Set-Cookie': ['login=1'] } }
  const answer = (id: number): Promise<unknown> =>
    run('answer', { id, resourceType: 'xhr', ...cookie })
  await run('request', { id: 7, url: 'https://site.com/slow', resourceType: 'ping' })
  expect(await answer(7)).toEqual({})
  dropRunningRequests()
  expect(await answer(7)).toEqual({ cancel: true })
  await run('request', { id: 8, url: 'https://site.com/', resourceType: 'xhr' })
  expect(await answer(8)).toEqual({})
})

it('refuses background programs of a site and nothing else', async () => {
  expect(await run('send', { requestHeaders: { 'Service-Worker': 'script' } })).toEqual({
    cancel: true
  })
  expect(await run('send', { requestHeaders: { Accept: '*/*' } })).toEqual({
    requestHeaders: { Accept: '*/*' }
  })
})

it('asks about copying one at a time, and at most three times', () => {
  const replies: boolean[] = []
  const copy = (): void =>
    permission({ id: 3 }, 'clipboard-sanitized-write', (yes) => replies.push(yes), {
      requestingUrl: 'https://chato.com/x',
      isMainFrame: true
    })
  copy()
  copy()
  copy()
  expect(sent).toHaveLength(1)
  expect(replies).toEqual([false, false])
  for (let at = 0; at < 5; at += 1) {
    answerQuestion(sent.at(-1)?.id ?? '', 'no')
    copy()
  }
  expect(sent).toHaveLength(3)
})

describe('the official trade site', () => {
  let request = 100
  const TRADE = 'https://www.pathofexile.com/trade2'
  const goes = (url: string, more: object = {}): Promise<Record<string, unknown>> =>
    run('request', { id: ++request, url, resourceType: 'mainFrame', webContentsId: 3, ...more })
  const kinds = (): string[] => sent.map(({ kind }) => kind)
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 * ++request })
    outside.mockClear()
    web.resolveHost.mockClear()
    forgetPresses(3)
    openedByPerson(3)
  })
  afterEach(() => void vi.useRealTimers())

  it('never loads here, and opens in the own browser when the person went there', async () => {
    expect(await goes(TRADE)).toEqual({ cancel: true })
    expect(outside.mock.calls).toEqual([[TRADE]])
    expect(sent).toEqual([{ kind: 'trade-outside', page: 3 }])
    expect(web.resolveHost).not.toHaveBeenCalled()
  })

  it('is recognized at the end of a redirect, however slow, and opens once', async () => {
    const id = ++request
    expect(await goes('https://short.com/a', { id })).toEqual({})
    vi.setSystemTime(Date.now() + 20_000)
    expect(await goes(TRADE, { id })).toEqual({ cancel: true })
    expect(await goes(`${TRADE}/again`)).toEqual({ cancel: true })
    expect(outside).toHaveBeenCalledOnce()
    expect(kinds()).toEqual(['trade-outside', 'wants-page'])
  })

  it('opens nothing for a page that goes there alone: it asks', async () => {
    await goes('https://site.com/')
    for (let at = 0; at < 20; at += 1) {
      expect(await goes(`${TRADE}/${at}`)).toEqual({ cancel: true })
    }
    expect(outside).not.toHaveBeenCalled()
    expect(new Set(kinds())).toEqual(new Set(['wants-page']))
  })

  it('takes a press for a moment only, and for one departure', async () => {
    await goes('https://site.com/')
    pressedByPerson(3)
    vi.setSystemTime(Date.now() + 6_000)
    await goes(TRADE)
    expect(outside).not.toHaveBeenCalled()
    pressedByPerson(3)
    await goes(TRADE)
    await goes(`${TRADE}/2`)
    expect(outside).toHaveBeenCalledOnce()
    // Only pages of the Browser tab have presses.
    pressedByPerson(99)
    await goes(`${TRADE}/3`, { webContentsId: 99 })
    expect(outside).toHaveBeenCalledOnce()
  })

  it('stays closed inside a frame of another site, in silence', async () => {
    expect(await goes(TRADE, { resourceType: 'subFrame' })).toEqual({ cancel: true })
    expect(outside).not.toHaveBeenCalled()
    expect(sent).toEqual([])
  })

  it('leaves the rest of the game’s site and the addresses that look like it in the app', async () => {
    for (const url of [
      'https://www.pathofexile.com/forum',
      'https://www.pathofexile.com.evil.com/trade2',
      'https://pathofexile2.com/'
    ]) {
      expect(await goes(url)).toEqual({})
    }
    expect(outside).not.toHaveBeenCalled()
  })
})
