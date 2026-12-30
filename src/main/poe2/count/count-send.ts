import countAddress from '../../../shared/poe2/count/count-address.json'
import {
  MOST_PING_MINUTES,
  PING_MINUTES,
  PING_TYPE,
  writePing,
  type Ping
} from '../../../shared/poe2/count/ping'

const PATIENCE_MS = 15_000
const MOST_ANSWER_BYTES = 1024
const PRETEND = /^http:\/\/127\.0\.0\.1:\d+\//

/** What tells the app a person installed from any other copy. */
export type CopyFacts = {
  readonly isPackaged: boolean
  readonly isTestCopy: boolean
  /** The installer leaves its uninstaller beside the program; a build only put together has none. */
  readonly isInstalled: boolean
  /** Opened with the data a person has, and not with a folder made for a test. */
  readonly hasUsualData: boolean
  /** Opened to be driven from outside, as the proofs do. */
  readonly isDriven: boolean
  readonly env: NodeJS.ProcessEnv
}

/** Where the count goes, or null to count nothing. Only the app of a person has the real address. */
export function countAddressOf(
  copy: CopyFacts,
  real: string = countAddress.address
): string | null {
  const { env } = copy
  if (!copy.isPackaged || copy.isTestCopy) {
    const pretend = env.POE2_PRETEND_COUNT
    return pretend && PRETEND.test(pretend) ? pretend : null
  }
  const isProof =
    copy.isDriven || !!env.CI || !!env.GITHUB_ACTIONS || env.ORCA_BACKGROUND_LAUNCH === '1'
  if (isProof || !copy.isInstalled || !copy.hasUsualData) {
    return null
  }
  const url = URL.parse(real)
  return url?.protocol === 'https:' && url.username === '' && url.password === '' ? url.href : null
}

async function shortAnswer(response: Response): Promise<unknown> {
  const reader = response.body?.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    total += part.value.byteLength
    if (total > MOST_ANSWER_BYTES) {
      await reader?.cancel().catch(() => undefined)
      return null
    }
    chunks.push(part.value)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/** The two words of the ping and nothing else: no cookie, no account, no language and nothing of this
 *  PC. In how many minutes to come again, or null when it was not counted. */
export async function sendPing(
  address: string,
  ping: Ping,
  signal: AbortSignal
): Promise<number | null> {
  try {
    const response = await globalThis.fetch(address, {
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(PATIENCE_MS)]),
      headers: { 'Content-Type': PING_TYPE, 'User-Agent': 'PathOfNewbie' },
      body: writePing(ping)
    })
    const { ok, again } = Object(await shortAnswer(response))
    if (!response.ok || ok !== true) {
      return null
    }
    return typeof again === 'number' && again >= PING_MINUTES
      ? Math.min(again, MOST_PING_MINUTES)
      : PING_MINUTES
  } catch {
    return null
  }
}
