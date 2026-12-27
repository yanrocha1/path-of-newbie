import { Poe2BuildError } from '../../../shared/poe2/build'
import {
  resolvePobBuildLink,
  type ResolvedPobBuildLink
} from '../../../shared/poe2/build/build-site-links'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { MAX_POB_CODE_BYTES, MAX_POB_FETCH_TIMEOUT_MS, MAX_POB_REDIRECTS } from './build-limits'

const ALLOWED_REDIRECT_HOSTS: ReadonlySet<string> = new Set([
  'pobb.in',
  'maxroll.gg',
  'www.maxroll.gg',
  'poe.ninja',
  'www.poe.ninja',
  'poe2db.tw',
  'pastebin.com',
  'www.pastebin.com',
  'pob.codes',
  'api.pob.codes',
  'pastebinp.com',
  'rentry.co'
])

const OFFLINE_ERROR_CODES: ReadonlySet<string> = new Set([
  'ENOTFOUND',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'EAI_AGAIN',
  'ERR_INTERNET_DISCONNECTED'
])

function assertAllowedRedirectTarget(location: string, currentUrl: string): string {
  let target: URL
  try {
    target = new URL(location, currentUrl)
  } catch {
    throw new Poe2BuildError('link-not-accepted', 'invalid redirect URL')
  }
  if (
    target.protocol !== 'https:' ||
    target.username ||
    target.password ||
    target.port ||
    !ALLOWED_REDIRECT_HOSTS.has(target.hostname.toLowerCase())
  ) {
    throw new Poe2BuildError('link-not-accepted', 'redirect leaves allowed hosts')
  }
  return target.toString()
}

function errorCodeOf(error: unknown): string | null {
  if (typeof error !== 'object' || error === null) {
    return null
  }
  if ('code' in error && typeof (error as { code?: unknown }).code === 'string') {
    return (error as { code: string }).code
  }
  if ('cause' in error) {
    return errorCodeOf((error as { cause?: unknown }).cause)
  }
  return null
}

function classifyNetworkFailure(error: unknown, isOnline?: () => boolean): Poe2BuildError {
  if (error instanceof Poe2BuildError) {
    return error
  }
  if (isOnline && !isOnline()) {
    return new Poe2BuildError('offline', 'device is offline', { cause: error })
  }
  const code = errorCodeOf(error)
  if (code && OFFLINE_ERROR_CODES.has(code)) {
    return new Poe2BuildError('offline', `network error ${code}`, { cause: error })
  }
  return new Poe2BuildError('site-unreachable', 'failed to download build from site', {
    cause: error
  })
}

async function readBoundedResponseText(response: Response, maxBytes: number): Promise<string> {
  const declaredLength = response.headers.get('content-length')
  if (declaredLength !== null) {
    const parsedLength = Number.parseInt(declaredLength, 10)
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new Poe2BuildError('too-large', 'remote response exceeds size limit')
    }
  }

  if (!response.body) {
    const text = await response.text()
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Poe2BuildError('too-large', 'remote response exceeds size limit')
    }
    return text
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      if (!value) {
        continue
      }
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        throw new Poe2BuildError('too-large', 'remote response exceeds size limit')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const combined = Buffer.concat(chunks, total)
  return new TextDecoder('utf-8', { fatal: false }).decode(combined)
}

export type FetchPobBuildDeps = {
  readonly fetchFn?: typeof fetch
  readonly isOnline?: () => boolean
  readonly timeoutMs?: number
  readonly maxBytes?: number
}

/** Downloads a raw PoB2 build code from an allowlisted HTTPS site with redirect, time, and size caps. */
export async function fetchPobBuildCode(
  rawUrl: string,
  deps: FetchPobBuildDeps = {}
): Promise<{ readonly resolved: ResolvedPobBuildLink; readonly code: string }> {
  const resolved = resolvePobBuildLink(rawUrl)
  if (deps.isOnline && !deps.isOnline()) {
    throw new Poe2BuildError('offline', 'device is offline')
  }

  const fetchFn = deps.fetchFn ?? globalThis.fetch
  const timeoutMs = deps.timeoutMs ?? MAX_POB_FETCH_TIMEOUT_MS
  const maxBytes = deps.maxBytes ?? MAX_POB_CODE_BYTES
  const userAgent = `${POE2_APP_IDENTITY.executableName}/1.0 (PoB2 build import)`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  timer.unref?.()

  try {
    let currentUrl = resolved.fetchUrl
    for (let hop = 0; hop <= MAX_POB_REDIRECTS; hop += 1) {
      let response: Response
      try {
        response = await fetchFn(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': userAgent,
            Accept: 'text/plain, */*;q=0.1'
          }
        })
      } catch (error) {
        throw classifyNetworkFailure(error, deps.isOnline)
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location')
        if (!location || hop === MAX_POB_REDIRECTS) {
          throw new Poe2BuildError('site-unreachable', 'invalid or excessive redirect')
        }
        currentUrl = assertAllowedRedirectTarget(location, currentUrl)
        continue
      }

      if (!response.ok) {
        throw new Poe2BuildError('site-unreachable', `HTTP ${response.status}`)
      }

      try {
        return { resolved, code: await readBoundedResponseText(response, maxBytes) }
      } catch (error) {
        // The connection can also drop, or time out, halfway through the body.
        throw classifyNetworkFailure(error, deps.isOnline)
      }
    }
    throw new Poe2BuildError('site-unreachable', 'too many redirects')
  } finally {
    clearTimeout(timer)
  }
}
