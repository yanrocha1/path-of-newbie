import type { Poe2ReportSent } from '../../../shared/poe2/report'
import sendAddress from '../../../shared/poe2/report/send-address.json'
import {
  packReport,
  SENT_REPORT_LIMITS,
  SENT_REPORT_TYPE,
  type SentReport
} from '../../../shared/poe2/report/sent-report'

export const REPORT_PATIENCE_MS = 30_000
const MOST_ANSWER_BYTES = 4 * 1024
const PRETEND = /^http:\/\/127\.0\.0\.1:\d+\//

function onlyHttps(address: string): string | null {
  const url = URL.parse(address)
  return url?.protocol === 'https:' && url.username === '' && url.password === '' ? url.href : null
}

/** Where reports go, or null to send none. An installed app has only the address of our own file. A
 *  test copy may be given a pretend one of this same PC, and one that runs hidden never asks the real one. */
export function reportAddress(
  isPackaged: boolean,
  env: NodeJS.ProcessEnv,
  real: string = sendAddress.address
): string | null {
  if (isPackaged) {
    return onlyHttps(real)
  }
  const pretend = env.POE2_PRETEND_REPORTS
  if (pretend) {
    return PRETEND.test(pretend) ? pretend : null
  }
  return env.ORCA_BACKGROUND_LAUNCH === '1' ? null : onlyHttps(real)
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
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return null
  }
}

/** The report and nothing else: no cookie, no account and nothing that names this PC. A page that is
 *  not our service, as the one of a hotel's network, is not a yes. */
async function post(
  address: string,
  body: Uint8Array<ArrayBuffer>,
  patienceMs: number
): Promise<Poe2ReportSent> {
  const signal = AbortSignal.timeout(patienceMs)
  try {
    const response = await globalThis.fetch(address, {
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal,
      headers: { 'Content-Type': SENT_REPORT_TYPE, 'User-Agent': 'PathOfNewbie' },
      body
    })
    const answer = Object(await shortAnswer(response))
    if (response.ok) {
      return answer.ok === true ? 'sent' : 'refused'
    }
    if (answer.why === 'hour') {
      return 'hour'
    }
    // `later`: its storage took all it takes in a day. Without a word of ours, 429 is Cloudflare
    // itself saying the same of the whole service.
    const isFull = ['full', 'later'].includes(answer.why) || response.status === 429
    return isFull ? 'full' : 'refused'
  } catch {
    return signal.aborted ? 'slow' : 'offline'
  }
}

/** One report leaves once: a second press while it leaves waits for the same answer, and one that
 *  arrived is not sent again. */
export function createReportSender(
  address: string,
  patienceMs = REPORT_PATIENCE_MS
): (report: SentReport) => Promise<Poe2ReportSent> {
  const arrived = new Set<string>()
  const leaving = new Map<string, Promise<Poe2ReportSent>>()
  return (report) => {
    const { id } = report
    if (arrived.has(id)) {
      return Promise.resolve('sent')
    }
    const already = leaving.get(id)
    if (already) {
      return already
    }
    const body = packReport(report)
    if (body.byteLength > SENT_REPORT_LIMITS.bytes) {
      return Promise.resolve('big')
    }
    const going = post(address, body, patienceMs)
      .then((outcome) => {
        if (outcome === 'sent') {
          arrived.add(id)
        }
        return outcome
      })
      .finally(() => leaving.delete(id))
    leaving.set(id, going)
    return going
  }
}
