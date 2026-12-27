import { describe, expect, it, vi } from 'vitest'
import {
  installPrivilegedWindowNavigationPolicy,
  normalizePrivilegedExternalUrl
} from './privileged-window-navigation'

const opened = vi.hoisted(() => ({ system: vi.fn(), browser: vi.fn(async () => undefined) }))
vi.mock('electron', () => ({ shell: { openExternal: opened.system } }))
vi.mock('../../poe2/sign-in/open-in-browser', () => ({ openInBrowser: opened.browser }))

it('poe2: opens the trade site once, and every other address as before', () => {
  const trade = 'https://www.pathofexile.com/trade2'
  const login = 'https://claude.ai/login'
  let open = (_details: { url: string }): unknown => null
  let navigate = (_event: unknown, _url: string): void => {}
  installPrivilegedWindowNavigationPolicy({
    getURL: () => 'file:///C:/app/index.html',
    setWindowOpenHandler: (handler: typeof open) => (open = handler),
    on: (_name: string, handler: typeof navigate) => (navigate = handler)
  } as never)
  const preventDefault = vi.fn()
  expect(open({ url: trade })).toEqual({ action: 'deny' })
  open({ url: trade })
  navigate({ preventDefault }, trade)
  expect(preventDefault).toHaveBeenCalledOnce()
  expect(opened.browser).toHaveBeenCalledExactlyOnceWith(trade)
  expect(opened.system).not.toHaveBeenCalled()
  open({ url: login })
  navigate({ preventDefault }, login)
  expect(opened.system.mock.calls).toEqual([[login], [login]])
})

describe('normalizePrivilegedExternalUrl', () => {
  it('allows exact Orca support mailto and safe http(s) URLs', () => {
    expect(normalizePrivilegedExternalUrl('mailto:help@stably.ai')).toBe('mailto:help@stably.ai')
    expect(normalizePrivilegedExternalUrl('  MAILTO:Help@Stably.ai  ')).toBe(
      'MAILTO:Help@Stably.ai'
    )
    expect(normalizePrivilegedExternalUrl('https://console.onorca.dev')).toBe(
      'https://console.onorca.dev/'
    )
  })

  it('rejects arbitrary mailto recipients, query headers, and non-http schemes', () => {
    expect(
      normalizePrivilegedExternalUrl('mailto:help@stably.ai?body=hello&attach=/etc/passwd')
    ).toBeNull()
    expect(
      normalizePrivilegedExternalUrl('mailto:help@stably.ai?bcc=attacker@example.com')
    ).toBeNull()
    expect(normalizePrivilegedExternalUrl('mailto:someone-else@example.com')).toBeNull()
    expect(
      normalizePrivilegedExternalUrl('mailto:help@stably.ai%0Abcc:attacker@example.com')
    ).toBeNull()
    expect(normalizePrivilegedExternalUrl('javascript:alert(1)')).toBeNull()
    expect(normalizePrivilegedExternalUrl('file:///etc/passwd')).toBeNull()
  })
})
