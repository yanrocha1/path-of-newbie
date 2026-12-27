import { describe, expect, it } from 'vitest'
import { Poe2BuildError } from '../../../shared/poe2/build'
import { resolvePobBuildLink } from '../../../shared/poe2/build/build-site-links'
import { fetchPobBuildCode } from './build-links'

async function expectAsyncErrorCode(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(Poe2BuildError)
    expect((error as Poe2BuildError).code).toBe(code)
    return
  }
  throw new Error(`Expected Poe2BuildError(${code})`)
}

describe('resolvePobBuildLink', () => {
  it.each([
    ['https://pobb.in/AbCd1234', 'pobb.in', 'https://pobb.in/AbCd1234/raw'],
    ['https://pobb.in/pob/AbCd1234', 'pobb.in', 'https://pobb.in/AbCd1234/raw'],
    ['https://pobb.in/u/player1/AbCd1234', 'pobb.in', 'https://pobb.in/u/player1/AbCd1234/raw'],
    [
      'https://maxroll.gg/poe2/pob/xy1234ab',
      'maxroll.gg',
      'https://maxroll.gg/poe2/api/pob/xy1234ab'
    ],
    ['https://poe.ninja/poe2/pob/1a2b3c', 'poe.ninja', 'https://poe.ninja/poe2/pob/raw/1a2b3c'],
    ['https://poe2.ninja/pob/1a2b3c', 'poe.ninja', 'https://poe.ninja/poe2/pob/raw/1a2b3c'],
    ['https://poe2db.tw/pob/9z8y7x', 'poe2db.tw', 'https://poe2db.tw/pob/9z8y7x/raw'],
    ['https://pastebin.com/aBcDe123', 'pastebin.com', 'https://pastebin.com/raw/aBcDe123'],
    ['https://pob.codes/b/a-B_c1?x=1#y', 'pob.codes', 'https://api.pob.codes/a-B_c1/raw'],
    ['https://pastebinp.com/aBcDe123', 'pastebinp.com', 'https://pastebinp.com/raw/aBcDe123'],
    ['https://rentry.co/abcde', 'rentry.co', 'https://rentry.co/paste/abcde/raw']
  ])('maps verified link %s -> %s', (input, site, expectedFetch) => {
    expect(resolvePobBuildLink(input)).toMatchObject({ site, fetchUrl: expectedFetch })
  })

  it.each([
    'http://pobb.in/AbCd1234',
    'https://evil.example/AbCd1234',
    'https://mobalytics.gg/poe-2/builds/something',
    'https://rentry.co/abcde/edit',
    'https://pob.codes/abcde',
    'https://pastebinp.com/a/b/c',
    'https://api.pob.codes/abcde/raw',
    'https://constructor/b/abcde',
    'https://user:pass@pobb.in/AbCd1234',
    'https://pobb.in:8443/AbCd1234',
    'https://pobb.in/../../etc/passwd',
    'file:///C:/builds/test.xml',
    'not a url'
  ])('rejects unaccepted or unsafe link %s', (input) => {
    expect(() => resolvePobBuildLink(input)).toThrow(Poe2BuildError)
    try {
      resolvePobBuildLink(input)
    } catch (error) {
      expect((error as Poe2BuildError).code).toBe('link-not-accepted')
    }
  })
})

describe('fetchPobBuildCode', () => {
  it('blocks redirects outside the allowlist and downgrades to HTTP', async () => {
    const evilRedirectFetch: typeof fetch = async () =>
      new Response(null, { status: 302, headers: { location: 'https://evil.example/steal' } })
    await expectAsyncErrorCode(
      fetchPobBuildCode('https://pobb.in/AbCd1234', { fetchFn: evilRedirectFetch }),
      'link-not-accepted'
    )

    const httpDowngradeFetch: typeof fetch = async () =>
      new Response(null, { status: 301, headers: { location: 'http://pobb.in/AbCd1234/raw' } })
    await expectAsyncErrorCode(
      fetchPobBuildCode('https://pobb.in/AbCd1234', { fetchFn: httpDowngradeFetch }),
      'link-not-accepted'
    )
  })

  it('follows one redirect inside the allowlist and returns body text', async () => {
    let calls = 0
    const allowlistedRedirectFetch: typeof fetch = async (input) => {
      calls += 1
      if (calls === 1) {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://pobb.in/AbCd1234/raw' }
        })
      }
      expect(String(input)).toBe('https://pobb.in/AbCd1234/raw')
      return new Response('eJyrVkrLz1eyAgAPJgN8', { status: 200 })
    }
    const result = await fetchPobBuildCode('https://pobb.in/pob/AbCd1234', {
      fetchFn: allowlistedRedirectFetch
    })
    expect(result.code).toBe('eJyrVkrLz1eyAgAPJgN8')
    expect(calls).toBe(2)
  })

  it('reports offline, site-unreachable, and too-large accurately', async () => {
    await expectAsyncErrorCode(
      fetchPobBuildCode('https://pobb.in/AbCd1234', { isOnline: () => false }),
      'offline'
    )

    const dnsFailFetch: typeof fetch = async () => {
      const err = new TypeError('fetch failed')
      ;(err as { cause?: unknown }).cause = { code: 'ENOTFOUND' }
      throw err
    }
    await expectAsyncErrorCode(
      fetchPobBuildCode('https://pobb.in/AbCd1234', { fetchFn: dnsFailFetch }),
      'offline'
    )

    const http500Fetch: typeof fetch = async () => new Response('error', { status: 503 })
    await expectAsyncErrorCode(
      fetchPobBuildCode('https://pobb.in/AbCd1234', { fetchFn: http500Fetch }),
      'site-unreachable'
    )

    const oversizedFetch: typeof fetch = async () => new Response('A'.repeat(2048), { status: 200 })
    await expectAsyncErrorCode(
      fetchPobBuildCode('https://pobb.in/AbCd1234', { fetchFn: oversizedFetch, maxBytes: 512 }),
      'too-large'
    )
  })

  it('calls a connection that drops halfway through the body unreachable, not a bad code', async () => {
    const droppedFetch: typeof fetch = async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('eJyr'))
            controller.error(new TypeError('terminated'))
          }
        })
      )
    await expectAsyncErrorCode(
      fetchPobBuildCode('https://pobb.in/AbCd1234', { fetchFn: droppedFetch }),
      'site-unreachable'
    )
  })
})
