// Takes "this app is open", and gives the numbers to whoever has the owner's key. Nothing here writes
// down an internet address, nor what came in a request that was refused.
import { MOST_PING_BYTES, PING_TYPE, readPing } from '../src/shared/poe2/count/ping'
import type { Counter, CounterLimits } from './contar'

export type ServiceSettings = {
  CONTADOR: Counter
  /** The owner's key. Only in Cloudflare's own secrets; without it the numbers have no door. */
  CHAVE_DO_DONO?: string
  POR_HORA_DE_UM_ENDERECO?: string
  NOVOS_POR_HORA_DE_UM_ENDERECO?: string
  RITMO_CALMO_ATE?: string
  POR_HORA?: string
  INSTALACOES_POR_DIA?: string
}

const LEAST_KEY = 32

function answer(status: number, body: object): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  })
}
const no = (status: number): Response => answer(status, { ok: false })

function limitOf(written: string | undefined, usual: number): number {
  const limit = Number(written)
  return written !== undefined && Number.isSafeInteger(limit) && limit >= 0 ? limit : usual
}

const limitsOf = (settings: ServiceSettings): CounterLimits => ({
  ofHome: limitOf(settings.POR_HORA_DE_UM_ENDERECO, 120),
  newOfHome: limitOf(settings.NOVOS_POR_HORA_DE_UM_ENDERECO, 20),
  calm: limitOf(settings.RITMO_CALMO_ATE, 2000),
  ofHour: limitOf(settings.POR_HORA, 3000),
  installsOfDay: limitOf(settings.INSTALACOES_POR_DIA, 10_000)
})

const printOf = async (text: string): Promise<string> =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).join()

/** By their prints, so the time it takes says nothing of the key. */
async function hasKey(request: Request, key: string): Promise<boolean> {
  const said = request.headers.get('Authorization') ?? ''
  return (await printOf(said)) === (await printOf(`Bearer ${key}`))
}

async function takePing(
  request: Request,
  settings: ServiceSettings,
  now: number
): Promise<Response> {
  if (request.method !== 'POST') {
    return no(405)
  }
  // A page in someone's browser cannot send this type without asking first, and nobody answers it.
  if (request.headers.get('Content-Type') !== PING_TYPE) {
    return no(415)
  }
  const told = Number(request.headers.get('Content-Length'))
  if (!Number.isSafeInteger(told) || told <= 0 || told > MOST_PING_BYTES) {
    return no(413)
  }
  const ping = readPing(await request.text())
  if (!ping) {
    return no(400)
  }
  const again = await settings.CONTADOR.opened({
    ...ping,
    address: request.headers.get('CF-Connecting-IP') ?? '',
    now,
    limits: limitsOf(settings)
  })
  return again === null ? no(429) : answer(200, { ok: true, again })
}

export async function receive(
  request: Request,
  settings: ServiceSettings,
  now = Date.now()
): Promise<Response> {
  const place = new URL(request.url).pathname
  try {
    if (place === '/aberto') {
      return await takePing(request, settings, now)
    }
    const key = settings.CHAVE_DO_DONO ?? ''
    if (
      place === '/numeros' &&
      request.method === 'GET' &&
      key.length >= LEAST_KEY &&
      (await hasKey(request, key))
    ) {
      return answer(200, await settings.CONTADOR.numbers(now))
    }
    return no(404)
  } catch {
    // The plan's own daily limit ends here too. What went wrong is told to nobody.
    return no(503)
  }
}
