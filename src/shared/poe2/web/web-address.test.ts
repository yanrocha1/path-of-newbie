import { describe, expect, it } from 'vitest'
import { isPublicAnswer, isPublicHost, isWebPage, isWebRequest, readAddress, siteName } from '.'

describe('readAddress', () => {
  it('accepts web addresses, with or without https', () => {
    expect(readAddress(' pathofexile2.com ')).toEqual({ url: 'https://pathofexile2.com/' })
    expect(readAddress('https://www.pathofexile.com/trade2')).toEqual({
      url: 'https://www.pathofexile.com/trade2'
    })
    expect(readAddress('site.com:8443/a?b=c#d')).toEqual({ url: 'https://site.com:8443/a?b=c#d' })
  })

  it.each([
    '',
    'arco bom',
    'arco',
    'https://user:pass@site.com',
    'https://pathofexile.com@evil.com'
  ])('does not recognize %j', (written) =>
    expect(readAddress(written)).toEqual({ refused: 'unreadable' })
  )

  it.each([
    'file:///C:/Windows/system.ini',
    'javascript:alert(1)',
    'C:\\Windows\\notepad.exe',
    'ms-settings:privacy',
    'orca://pair',
    'orca-preview://x/y',
    'chrome://settings',
    'about:blank',
    'data:text/html,x',
    'view-source:https://a.com',
    'localhost',
    'http://localhost:6768',
    'http://127.0.0.1:9222/json',
    'http://127.1',
    'http://2130706433',
    'http://0x7f.0.0.1',
    'http://192.168.0.1',
    'http://10.1.2.3',
    'http://172.20.0.1',
    'http://169.254.169.254/latest',
    'http://[::1]:80',
    'http://[::ffff:127.0.0.1]',
    'http://[fd00::1]',
    'http://[fe80::1]',
    'http://[2002:7f00:1::]',
    'http://impressora.local',
    'http://roteador.lan',
    'http://app.localhost'
  ])('refuses %j as internal', (written) => {
    expect(readAddress(written)).toEqual({ refused: 'internal' })
  })
})

describe('public hosts', () => {
  it.each([
    'pathofexile.com',
    '8.8.8.8',
    '[2606:4700::1111]',
    '172.32.0.1',
    'a.b.c.',
    '[64:ff9b::808:808]'
  ])('reaches %s', (host) => expect(isPublicHost(host)).toBe(true))
  it.each([
    'localhost.',
    'servidor',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '100.64.1.1',
    '[::]',
    '[64:ff9b::7f00:1]',
    '[2001::1]'
  ])('does not reach %s', (host) => expect(isPublicHost(host)).toBe(false))
  it('looks at where a name led', () => {
    expect(isPublicAnswer('192.168.1.10')).toBe(false)
    expect(isPublicAnswer('::1')).toBe(false)
    expect(isPublicAnswer('104.18.1.1')).toBe(true)
    // The made-up address some VPNs give every site.
    expect(isPublicAnswer('198.18.0.7')).toBe(true)
  })
})

it('lets pages ask the network for web addresses only', () => {
  expect(isWebRequest('wss://www.pathofexile.com/live')).toBe(true)
  expect(isWebRequest('ws://127.0.0.1:6768')).toBe(false)
  expect(isWebRequest('file:///C:/a.txt')).toBe(false)
  expect(isWebPage('wss://site.com')).toBe(false)
  expect(isWebPage(undefined)).toBe(false)
})

it('names the site', () => {
  expect(siteName('https://www.poe2wiki.net/wiki/A')).toBe('poe2wiki.net')
  expect(siteName('')).toBe('')
})
