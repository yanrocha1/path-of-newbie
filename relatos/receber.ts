// Takes the app's reports, and only takes: nothing here gives one back. The owner reads them with
// Cloudflare's own program (ler-relatos.ts).
import {
  SENT_REPORT_LIMITS,
  SENT_REPORT_TYPE,
  unpackReport,
  type SentReport
} from '../src/shared/poe2/report/sent-report'
import { KEEP_DAYS, type Gate, type GateLimits } from './porteiro'

const REPORT_PREFIX = 'relato:'
const MEGABYTE = 1024 * 1024

/** What this service uses of Workers KV: it stores, and has no way to read. */
export type ReportStorage = {
  put(
    key: string,
    value: Uint8Array,
    options: { expirationTtl: number; metadata: { at: number; bytes: number } }
  ): Promise<void>
}

export type ServiceSettings = {
  RELATOS: ReportStorage
  PORTEIRO: Gate
  POR_HORA?: string
  POR_DIA?: string
  MB_POR_DIA?: string
  MB_AO_TODO?: string
}

type Why = 'where' | 'how' | 'format' | 'size' | 'hour' | 'full' | 'later'

function answer(status: number, body: { ok: true } | { ok: false; why: Why }): Response {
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
  const limits = limitsOf(settings)
  const answered = await gate.enter({ id, bytes: bytes.byteLength, address, now, limits })
  if (answered === 'kept') {
    return answer(200, { ok: true })
  }
  if (answered !== 'go') {
    return no(answered === 'hour' ? 429 : 503, answered)
  }
  try {
    await storage.put(`${REPORT_PREFIX}${id}`, bytes, {
      expirationTtl: KEEP_DAYS * 24 * 3600,
      metadata: { at: now, bytes: bytes.byteLength }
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

export async function receive(
  request: Request,
  settings: ServiceSettings,
  now = Date.now()
): Promise<Response> {
  if (new URL(request.url).pathname !== '/relato') {
    return no(404, 'where')
  }
  if (request.method !== 'POST') {
    return no(405, 'how')
  }
  // A page in someone's browser cannot send this type without asking first, and nobody answers it.
  if (request.headers.get('Content-Type') !== SENT_REPORT_TYPE) {
    return no(415, 'how')
  }
  const told = Number(request.headers.get('Content-Length'))
  if (!Number.isSafeInteger(told) || told <= 0) {
    return no(411, 'size')
  }
  if (told > SENT_REPORT_LIMITS.bytes) {
    return no(413, 'size')
  }
  try {
    const bytes = await bodyOf(request, told)
    if (!bytes) {
      return no(413, 'size')
    }
    const report = unpackReport(bytes)
    if (!report) {
      return no(400, 'format')
    }
    const address = request.headers.get('CF-Connecting-IP') ?? ''
    return await keep(report, bytes, address, settings, now)
  } catch {
    // The plan's own daily limit ends here too. What went wrong is told to nobody.
    return no(503, 'later')
  }
}
