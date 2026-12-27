import { VERSION_FILE_URL } from '../../../shared/poe2/app-version'

const MOST_BYTES = 16 * 1024
const MOST_REDIRECTS = 2
const PATIENCE_MS = 10_000

const PRETEND = /^http:\/\/127\.0\.0\.1:\d+\//

/** The address to ask, or null to ask nobody. The app people have knows only the real one. A test copy
 *  may be given a pretend one of this same PC, and one that runs hidden never asks the real one. */
export function versionFileAddress(isReal: boolean, env: NodeJS.ProcessEnv): string | null {
  if (isReal) {
    return VERSION_FILE_URL
  }
  const pretend = env.POE2_PRETEND_VERSION_FILE
  if (pretend) {
    return PRETEND.test(pretend) ? pretend : null
  }
  return env.ORCA_BACKGROUND_LAUNCH === '1' ? null : VERSION_FILE_URL
}

/** How the installer is asked for, or null to never do it: an installer put over the app the person has
 *  is not for a test copy to open. One with a pretend file asks the same PC for everything, by the
 *  address it would have in the world, so the same rules hold for it. */
export function installerFetch(isReal: boolean, env: NodeJS.ProcessEnv): typeof fetch | null {
  if (isReal) {
    return globalThis.fetch
  }
  const pretend = env.POE2_PRETEND_VERSION_FILE
  if (!pretend || !PRETEND.test(pretend)) {
    return null
  }
  const { origin } = new URL(pretend)
  return (input, init) => {
    const { host, pathname, search } = new URL(String(input))
    return globalThis.fetch(`${origin}/${host}${pathname}${search}`, init)
  }
}

async function boundedText(response: Response): Promise<string> {
  if (Number(response.headers.get('content-length') ?? 0) > MOST_BYTES) {
    await response.body?.cancel().catch(() => undefined)
    throw new Error('the version file is too large')
  }
  const chunks: Uint8Array[] = []
  let total = 0
  const reader = response.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    total += value.byteLength
    if (total > MOST_BYTES) {
      await reader.cancel().catch(() => undefined)
      throw new Error('the version file is too large')
    }
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

/** Reads the public file. It takes nothing of the person, of this PC nor of this version: no cookie, no
 *  identifier, and the same words from everyone. A redirect may only stay in the same service. */
export async function fetchVersionFile(
  address: string,
  signal?: AbortSignal,
  fetchFn: typeof fetch = globalThis.fetch
): Promise<string> {
  const patience = AbortSignal.timeout(PATIENCE_MS)
  const { origin } = new URL(address)
  let url = address
  for (let hop = 0; hop <= MOST_REDIRECTS; hop += 1) {
    const response = await fetchFn(url, {
      redirect: 'manual',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: signal ? AbortSignal.any([signal, patience]) : patience,
      headers: { 'User-Agent': 'PathOfNewbie', Accept: 'application/json, text/plain' }
    })
    if (response.ok) {
      return boundedText(response)
    }
    await response.body?.cancel().catch(() => undefined)
    const next = response.headers.get('location')
    if (response.status < 300 || response.status >= 400 || !next) {
      throw new Error(`the version file answered ${response.status}`)
    }
    const target = new URL(next, url)
    if (target.origin !== origin || target.username || target.password) {
      throw new Error('the version file went to another service')
    }
    url = target.href
  }
  throw new Error('the version file went around too many times')
}
