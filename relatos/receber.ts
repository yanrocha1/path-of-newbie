// Takes the app's reports, and tells whoever has a report's number and secret what the owner wrote of
// it. Nothing here gives a report back: the owner reads them with Cloudflare's own program.
import {
  lockOf,
  readClaims,
  readState,
  STATUS_LIMITS,
  STATUS_TYPE,
  type ReportClaim,
  type ReportState
} from '../src/shared/poe2/report/report-status'
import {
  isReportNumber,
  SENT_REPORT_LIMITS,
  SENT_REPORT_TYPE,
  unpackReport,
  type SentAbout,
  type SentReport
} from '../src/shared/poe2/report/sent-report'
import { KEEP_DAYS, type Gate, type GateLimits } from './porteiro'

const REPORT_PREFIX = 'relato:'
const STATE_PREFIX = 'situacao:'
const MEGABYTE = 1024 * 1024

/** To group them without opening each one. The lock stays with the gate. */
export type ReportLabel = { at: number; bytes: number } & Partial<Omit<SentAbout, 'lock'>>

/** What this service uses of Workers KV: it reads only what the owner wrote, never a report. */
export type ReportStorage = {
  get(key: `${typeof STATE_PREFIX}${string}`): Promise<string | null>
  put(
    key: string,
    value: Uint8Array,
    options: { expirationTtl: number; metadata: ReportLabel }
  ): Promise<void>
}

export type ServiceSettings = {
  RELATOS: ReportStorage
  PORTEIRO: Gate
  POR_HORA?: string
  POR_DIA?: string
  MB_POR_DIA?: string
  MB_AO_TODO?: string
  PERGUNTAS_POR_HORA?: string
}

type Why = 'where' | 'how' | 'format' | 'size' | 'hour' | 'full' | 'later'

type Answer = { ok: true; reports?: (ReportState | null)[] } | { ok: false; why: Why }

function answer(status: number, body: Answer): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  })
}

const no = (status: number, why: Why): Response => answer(status, { ok: false, why })

function limitOf(written: string | undefined, usual: number): number {
  const limit = Number(written)
  return written !== undefined && Number.isSafeInteger(limit) && limit >= 0 ? limit : usual
}

const limitsOf = (settings: ServiceSettings): GateLimits => ({
  ofHour: limitOf(settings.POR_HORA, 10),
  ofDay: limitOf(settings.POR_DIA, 40),
  bytesOfDay: limitOf(settings.MB_POR_DIA, 100) * MEGABYTE,
  bytes: limitOf(settings.MB_AO_TODO, 900) * MEGABYTE
})

async function keep(
  report: SentReport,
  bytes: Uint8Array,
  address: string,
  settings: ServiceSettings,
  now: number
): Promise<Response> {
  const { RELATOS: storage, PORTEIRO: gate } = settings
  const { id } = report
  const { lock = null, ...about } = report.about ?? {}
  const limits = limitsOf(settings)
  const answered = await gate.enter({ id, bytes: bytes.byteLength, address, now, limits, lock })
  if (answered === 'kept') {
    return answer(200, { ok: true })
  }
  if (answered !== 'go') {
    return no(answered === 'hour' ? 429 : 503, answered)
  }
  try {
    await storage.put(`${REPORT_PREFIX}${id}`, bytes, {
      expirationTtl: KEEP_DAYS * 24 * 3600,
      metadata: { at: now, bytes: bytes.byteLength, ...about }
    })
  } catch (error) {
    await gate.release(id)
    throw error
  }
  await gate.done(id)
  return answer(201, { ok: true })
}

/** Null when more comes than it told: nothing past that is read, however long it goes on. */
async function bodyOf(request: Request, told: number): Promise<Uint8Array | null> {
  const bytes = new Uint8Array(told)
  const reader = request.body?.getReader()
  let at = 0
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    if (at + part.value.byteLength > told) {
      // Not waited for: whoever sends without end may also never let go.
      reader?.cancel().catch(() => undefined)
      return null
    }
    bytes.set(part.value, at)
    at += part.value.byteLength
  }
  return bytes.subarray(0, at)
}

const NOTHING_YET: ReportState = { seen: false, fixed: null, answer: null }

async function tell(
  claims: ReportClaim[],
  address: string,
  { RELATOS: storage, PORTEIRO: gate, PERGUNTAS_POR_HORA }: ServiceSettings,
  now: number
): Promise<Response> {
  const asks = await Promise.all(
    claims.map(async ({ id, secret }) => ({ id, lock: await lockOf(secret) }))
  )
  const ofHour = limitOf(PERGUNTAS_POR_HORA, 30)
  const opened = await gate.opens({ asks, address, now, ofHour })
  if (opened === 'hour') {
    return no(429, 'hour')
  }
  const reports = await Promise.all(
    asks.map(async ({ id }, index) => {
      if (!opened[index]) {
        return null
      }
      const written = await storage.get(`${STATE_PREFIX}${id}`)
      return (written === null ? null : readState(written)) ?? NOTHING_YET
    })
  )
  return answer(200, { ok: true, reports })
}

const DOORS = {
  '/relato': { type: SENT_REPORT_TYPE, bytes: SENT_REPORT_LIMITS.bytes },
  '/situacao': { type: STATUS_TYPE, bytes: STATUS_LIMITS.bytes }
}

export async function receive(
  request: Request,
  settings: ServiceSettings,
  now = Date.now()
): Promise<Response> {
  const place = new URL(request.url).pathname
  if (place !== '/relato' && place !== '/situacao') {
    return no(404, 'where')
  }
  const door = DOORS[place]
  if (request.method !== 'POST') {
    return no(405, 'how')
  }
  // A page in someone's browser cannot send these types without asking first, and nobody answers it.
  if (request.headers.get('Content-Type') !== door.type) {
    return no(415, 'how')
  }
  const told = Number(request.headers.get('Content-Length'))
  if (!Number.isSafeInteger(told) || told <= 0) {
    return no(411, 'size')
  }
  if (told > door.bytes) {
    return no(413, 'size')
  }
  try {
    const bytes = await bodyOf(request, told)
    if (!bytes) {
      return no(413, 'size')
    }
    const address = request.headers.get('CF-Connecting-IP') ?? ''
    if (place === '/situacao') {
      const claims = readClaims(new TextDecoder().decode(bytes), isReportNumber)
      return claims ? await tell(claims, address, settings, now) : no(400, 'format')
    }
    const report = unpackReport(bytes)
    return report ? await keep(report, bytes, address, settings, now) : no(400, 'format')
  } catch {
    // The plan's own daily limit ends here too. What went wrong is told to nobody.
    return no(503, 'later')
  }
}
