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
  readLabel,
  SENT_REPORT_LIMITS,
  SENT_REPORT_TYPE,
  type SentAbout,
  type SentLabel,
  wordsEnd
} from '../src/shared/poe2/report/sent-report'
import { KEEP_DAYS, KEEP_PHOTOS_DAYS, type Gate, type GateLimits } from './porteiro'

const REPORT_PREFIX = 'relato:'
const PHOTOS_PREFIX = 'foto:'
const STATE_PREFIX = 'situacao:'
const MEGABYTE = 1024 * 1024
const DAY_SECONDS = 24 * 3600

/** Cloudflare's own: it carries exactly so many bytes, and none of them pass through this code. */
declare const FixedLengthStream: new (bytes: number) => TransformStream<Uint8Array, Uint8Array>

/** To count and group them without opening each one. The lock stays with the gate. */
export type ReportLabel = { at: number; bytes: number; photos?: number } & Partial<
  Omit<SentAbout, 'lock'>
>

/** What this service uses of Workers KV: it reads only what the owner wrote, never a report. */
export type ReportStorage = {
  get(key: `${typeof STATE_PREFIX}${string}`): Promise<string | null>
  put(
    key: string,
    value: Uint8Array | ReadableStream<Uint8Array>,
    options: { expirationTtl: number; metadata: ReportLabel }
  ): Promise<void>
  list(options: { prefix: string; cursor?: string }): Promise<{
    keys: { metadata?: unknown }[]
    list_complete: boolean
    cursor?: string
  }>
}

export type ServiceSettings = {
  RELATOS: ReportStorage
  PORTEIRO: Gate
  POR_HORA?: string
  COM_FOTO_POR_DIA?: string
  MB_COM_FOTO_POR_DIA?: string
  MB_COM_FOTO?: string
  SEM_FOTO_POR_DIA?: string
  MB_SEM_FOTO_POR_DIA?: string
  MB_SEM_FOTO?: string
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
  withPhotos: {
    ofDay: limitOf(settings.COM_FOTO_POR_DIA, 200),
    bytesOfDay: limitOf(settings.MB_COM_FOTO_POR_DIA, 200) * MEGABYTE,
    bytes: limitOf(settings.MB_COM_FOTO, 600) * MEGABYTE
  },
  onlyWords: {
    ofDay: limitOf(settings.SEM_FOTO_POR_DIA, 300),
    bytesOfDay: limitOf(settings.MB_SEM_FOTO_POR_DIA, 25) * MEGABYTE,
    bytes: limitOf(settings.MB_SEM_FOTO, 250) * MEGABYTE
  }
})

/** By the labels alone. */
export async function photosKept(storage: Pick<ReportStorage, 'list'>): Promise<number> {
  let total = 0
  let cursor: string | undefined
  do {
    const page = await storage.list({ prefix: PHOTOS_PREFIX, ...(cursor && { cursor }) })
    for (const { metadata } of page.keys) {
      total += Number(Object(metadata).bytes) || 0
    }
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor)
  return total
}

type Body = { stream: ReadableStream<Uint8Array>; words: Uint8Array; rest: Uint8Array }

/** Reads the words and not the pictures behind them. `endOf` says how much to read by what was already
 *  read. Null when it is less or more than was told: nothing past that is read. */
async function openBody(
  { body: stream }: Request,
  told: number,
  endOf: (words: Uint8Array) => number | null
): Promise<Body | null> {
  if (!stream) {
    return null
  }
  const reader = stream.getReader()
  let words = new Uint8Array(0)
  let rest = new Uint8Array(0)
  for (let end = endOf(words); end !== words.byteLength; end = endOf(words)) {
    if (end === null || end < words.byteLength || end > told) {
      // Not waited for: whoever sends without end may also never let go.
      reader.cancel().catch(() => undefined)
      return null
    }
    let at = words.byteLength
    const longer = new Uint8Array(end)
    longer.set(words)
    while (at < end) {
      if (rest.byteLength === 0) {
        const { value, done } = await reader.read()
        if (done) {
          return null
        }
        rest = new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
      }
      const part = rest.subarray(0, end - at)
      longer.set(part, at)
      at += part.byteLength
      rest = rest.subarray(part.byteLength)
    }
    words = longer
  }
  if (words.byteLength === told && (rest.byteLength > 0 || !(await reader.read()).done)) {
    reader.cancel().catch(() => undefined)
    return null
  }
  reader.releaseLock()
  return { stream, words, rest }
}

async function carry({ stream, rest }: Body, to: WritableStream<Uint8Array>): Promise<void> {
  if (rest.byteLength > 0) {
    const writer = to.getWriter()
    await writer.write(rest)
    writer.releaseLock()
  }
  await stream.pipeTo(to)
}

/** The pictures go on as they came, unread: whoever opens them is who checks them (ler-relatos.ts). */
async function keepPhotos(
  storage: ReportStorage,
  key: string,
  body: Body,
  metadata: ReportLabel
): Promise<void> {
  const { readable, writable } = new FixedLengthStream(metadata.bytes)
  await Promise.all([
    storage.put(key, readable, {
      expirationTtl: KEEP_PHOTOS_DAYS * DAY_SECONDS,
      metadata
    }),
    carry(body, writable)
  ])
}

async function keep(
  { id, about: said }: SentLabel,
  body: Body,
  photos: number,
  address: string,
  settings: ServiceSettings,
  now: number
): Promise<Response> {
  const { RELATOS: storage, PORTEIRO: gate } = settings
  const { lock = null, ...about } = said ?? {}
  const bytes = body.words.byteLength
  const limits = limitsOf(settings)
  const answered = await gate.enter({ id, bytes, photos, address, now, limits, lock })
  if (answered !== 'go') {
    body.stream.cancel().catch(() => undefined)
    return answered === 'kept'
      ? answer(200, { ok: true })
      : no(answered === 'hour' ? 429 : 503, answered)
  }
  try {
    // The words last: they are what says that the report is there.
    if (photos > 0) {
      await keepPhotos(storage, `${PHOTOS_PREFIX}${id}`, body, { at: now, bytes: photos })
    }
    await storage.put(`${REPORT_PREFIX}${id}`, body.words, {
      expirationTtl: KEEP_DAYS * DAY_SECONDS,
      metadata: { at: now, bytes, photos, ...about }
    })
  } catch (error) {
    await gate.release(id)
    throw error
  }
  await gate.done(id)
  return answer(201, { ok: true })
}

async function take(
  request: Request,
  told: number,
  address: string,
  settings: ServiceSettings,
  now: number
): Promise<Response> {
  const body = await openBody(request, told, wordsEnd)
  const label = body && readLabel(body.words)
  const photos = label?.sizes.reduce((total, size) => total + size, 0) ?? 0
  if (!body || !label || body.words.byteLength + photos !== told) {
    body?.stream.cancel().catch(() => undefined)
    return no(400, 'format')
  }
  return keep(label, body, photos, address, settings, now)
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
    const address = request.headers.get('CF-Connecting-IP') ?? ''
    if (place === '/relato') {
      return await take(request, told, address, settings, now)
    }
    const body = await openBody(request, told, () => told)
    const claims = body && readClaims(new TextDecoder().decode(body.words), isReportNumber)
    return claims ? await tell(claims, address, settings, now) : no(400, 'format')
  } catch {
    // The plan's own daily limit ends here too. What went wrong is told to nobody.
    return no(503, 'later')
  }
}
