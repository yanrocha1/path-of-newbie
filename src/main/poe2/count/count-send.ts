import http from 'node:http'
import https from 'node:https'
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

/** By Node's own request and not by `fetch`, which adds the language and other words of its own and,
 *  stopped in the middle, opens one more connection. A redirect is only a strange answer here. */
function ask(address: string, body: string, signal: AbortSignal): Promise<string | null> {
  const url = new URL(address)
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? https : http).request(url, {
      method: 'POST',
      agent: false,
      signal,
      headers: {
        'Content-Type': PING_TYPE,
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': 'PathOfNewbie'
      }
    })
    request.on('error', reject)
    request.on('response', (response) => {
      const chunks: Buffer[] = []
      let total = 0
      response.on('error', reject)
      response.on('data', (chunk: Buffer) => {
        total += chunk.byteLength
        chunks.push(chunk)
        if (total > MOST_ANSWER_BYTES) {
          request.destroy()
          resolve(null)
        }
      })
      response.on('end', () =>
        resolve(response.statusCode === 200 ? Buffer.concat(chunks).toString('utf8') : null)
      )
    })
    request.end(body)
  })
}

/** The two words of the ping and nothing else: no cookie, no account, no language and nothing of this
 *  PC. In how many minutes to come again, or null when it was not counted. */
export async function sendPing(
  address: string,
  ping: Ping,
  signal: AbortSignal
): Promise<number | null> {
  try {
    const limit = AbortSignal.any([signal, AbortSignal.timeout(PATIENCE_MS)])
    const { ok, again } = Object(JSON.parse((await ask(address, writePing(ping), limit)) ?? 'null'))
    if (ok !== true) {
      return null
    }
    return typeof again === 'number' && again >= PING_MINUTES
      ? Math.min(again, MOST_PING_MINUTES)
      : PING_MINUTES
  } catch {
    return null
  }
}
