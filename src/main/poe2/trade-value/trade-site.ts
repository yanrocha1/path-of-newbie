import {
  adValues,
  onlyHeader,
  SHOWN_BY_SITE,
  type Listed,
  type TradeQuery
} from '../../../shared/poe2/trade'
import { readTradeAd, type TradeAd } from '../../../shared/poe2/trade-tools'

/** The only file of the app that asks anything of the official trade site: for a copied item, or for one
 *  the person asked the AI for. */
const SITE = 'https://www.pathofexile.com'
const PATIENCE_MS = 15_000
const MOST_BYTES = 2 * 1024 * 1024
export const MOST_READ = 10

/** Null to ask nobody. An installed app has only the real site; a test copy may be given a pretend one of
 *  this same PC, and one that runs hidden never asks the real one. */
export function tradeSiteAddress(isPackaged: boolean, env: NodeJS.ProcessEnv): string | null {
  if (isPackaged) {
    return SITE
  }
  const pretend = env.POE2_PRETEND_TRADE_SITE
  if (pretend) {
    return /^http:\/\/127\.0\.0\.1:\d+$/.test(pretend) ? pretend : null
  }
  return env.ORCA_BACKGROUND_LAUNCH === '1' ? null : SITE
}

export type Answer<T> =
  | { readonly is: 'ok'; readonly value: T; readonly headers: Headers }
  /** `failed` has no headers when nobody answered. */
  | {
      readonly is: 'failed'
      readonly headers: Headers | null
      readonly ofSite: boolean
      /** The connection dropped, or the site is down: the same may be asked once more. */
      readonly isDown?: true
      /** The site knows no such search: asked again as it is, the answer would be the same. */
      readonly badSearch?: boolean
    }
  | { readonly is: 'too-many' | 'refused' | 'league'; readonly headers: Headers }

export type Found = {
  readonly id: string
  readonly items: readonly string[]
  readonly total: number
}

const record = (raw: unknown): Record<string, unknown> =>
  typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
const ID = /^[\w-]{1,100}$/
/** The site's name for a search is the search itself, packed: as long as what was asked for. */
const SEARCH_ID = /^[\w-]{1,4000}={0,2}$/
const idOf = (raw: unknown, shape = ID): string | null =>
  typeof raw === 'string' && shape.test(raw) ? raw : null

async function textOf(response: Response): Promise<string | null> {
  const reader = response.body?.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    total += part.value.byteLength
    if (total > MOST_BYTES) {
      await reader?.cancel().catch(() => undefined)
      return null
    }
    chunks.push(part.value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

function jsonOf(text: string | null): unknown {
  try {
    return JSON.parse(text ?? '')
  } catch {
    return null
  }
}

/** One question, never asked again by itself. No cookie, no sign-in, and the app under its own name. A
 *  redirect is not followed: the site only sends elsewhere whoever it will not answer. */
async function ask<T>(
  address: string,
  body: string | null,
  read: (raw: unknown) => T | null,
  fetchFn: typeof fetch,
  patience: number
): Promise<Answer<T>> {
  let response: Response
  try {
    response = await fetchFn(address, {
      method: body === null ? 'GET' : 'POST',
      ...(body !== null && { body }),
      redirect: 'manual',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(patience),
      headers: {
        'User-Agent': 'PathOfNewbie',
        Accept: 'application/json',
        ...(body !== null && { 'Content-Type': 'application/json' })
      }
    })
  } catch {
    return { is: 'failed', headers: null, ofSite: false, isDown: true }
  }
  // What the headers say of the limits counts even when the rest never comes.
  let isCut = false
  const text = await textOf(response).catch(() => {
    isCut = true
    return null
  })
  const { status, headers } = response
  if (status === 429 || (status === 503 && headers.has('retry-after'))) {
    return { is: 'too-many', headers }
  }
  const isPage = /text\/html/i.test(headers.get('content-type') ?? '')
  const isCheck = headers.has('cf-mitigated') || (isPage && status < 500)
  if (isCheck || [401, 403, 451].includes(status) || (status >= 300 && status < 400)) {
    return { is: 'refused', headers }
  }
  const raw = jsonOf(text)
  if (status === 400 || status === 404) {
    const { message } = record(record(raw).error)
    return typeof message === 'string' && /league/i.test(message)
      ? { is: 'league', headers }
      : { is: 'failed', headers, ofSite: true, badSearch: status === 400 }
  }
  const value = status === 200 ? read(raw) : null
  return value === null
    ? { is: 'failed', headers, ofSite: true, ...((isCut || status >= 500) && { isDown: true }) }
    : { is: 'ok', value, headers }
}

function readFound(raw: unknown): Found | null {
  const { id, result, total } = record(raw)
  const known = idOf(id, SEARCH_ID)
  if (known === null || !Array.isArray(result)) {
    return null
  }
  const items = result.slice(0, MOST_READ).flatMap((one) => idOf(one) ?? [])
  if (result.length > 0 && items.length === 0) {
    return null
  }
  const said = typeof total === 'number' && Number.isInteger(total) ? total : 0
  return { id: known, items, total: Math.max(said, items.length) }
}

/** The site's own numbers of the piece, which are what its search compares. */
const shownBySite = (raw: unknown) => {
  const extended = record(record(record(raw).item).extended)
  return Object.fromEntries(
    SHOWN_BY_SITE.flatMap((name) => {
      const value = extended[name]
      return typeof value === 'number' && Number.isFinite(value) ? [[name, value]] : []
    })
  )
}

/** Only the price of each, what it gives, and since when. Who sells it is left out here: each gets a number that is
 *  only of this answer, so two ads of one person are not taken for two people. */
function readListed(raw: unknown): readonly Listed[] | null {
  const { result } = record(raw)
  if (!Array.isArray(result)) {
    return null
  }
  const sellers = new Map<string, string>()
  const markOf = (name: unknown): string | null => {
    if (typeof name !== 'string') {
      return null
    }
    const mark = sellers.get(name) ?? String(sellers.size)
    sellers.set(name, mark)
    return mark
  }
  return result.slice(0, MOST_READ).flatMap((one) => {
    const listing = record(record(one).listing)
    const { amount, currency } = record(listing.price)
    const { lines = [], totals = {}, itemLevel } = readTradeAd(one) ?? {}
    const header = onlyHeader(totals)
    const at = typeof listing.indexed === 'string' ? Date.parse(listing.indexed) : Number.NaN
    return typeof amount === 'number' &&
      Number.isFinite(amount) &&
      amount > 0 &&
      typeof currency === 'string' &&
      currency.length <= 40
      ? [
          {
            amount,
            currency,
            // Only what is bought at once has a fee in gold, or a way into the seller's hideout.
            instant: typeof listing.fee === 'number' || typeof listing.hideout_token === 'string',
            seller: markOf(record(listing.account).name),
            listedAt: Number.isFinite(at) ? at : null,
            ...(itemLevel && { itemLevel }),
            ...(lines.length + Object.keys(header).length > 0 && {
              gives: adValues(lines, { ...shownBySite(one), ...header }),
              lines: lines.map(({ text, kind, stat }) => ({ text, kind, stat }))
            })
          }
        ]
      : []
  })
}

/** Those that can still be bought, whole. What was sold comes as nothing, or is said to be gone. */
function readAds(raw: unknown): readonly TradeAd[] | null {
  const { result } = record(raw)
  return Array.isArray(result)
    ? result.slice(0, MOST_READ).flatMap((one) => readTradeAd(one) ?? [])
    : null
}

export function createTradeSite(
  address: string,
  fetchFn: typeof fetch = globalThis.fetch,
  patience = PATIENCE_MS
) {
  const fetchItems = <T>({ id, items }: Found, read: (raw: unknown) => T | null) =>
    ask(
      `${address}/api/trade2/fetch/${items.join(',')}?query=${encodeURIComponent(id)}&realm=poe2`,
      null,
      read,
      fetchFn,
      patience
    )
  return {
    search: (
      query: TradeQuery,
      league: string,
      price: 'asc' | 'desc' = 'asc'
    ): Promise<Answer<Found>> =>
      ask(
        `${address}/api/trade2/search/poe2/${encodeURIComponent(league)}`,
        JSON.stringify({ query, sort: { price } }),
        readFound,
        fetchFn,
        patience
      ),
    read: (found: Found, seen?: (raw: unknown) => void): Promise<Answer<readonly Listed[]>> =>
      fetchItems(found, (raw) => {
        const listed = readListed(raw)
        if (listed) {
          seen?.(raw)
        }
        return listed
      }),
    ads: (found: Found): Promise<Answer<readonly TradeAd[]>> => fetchItems(found, readAds)
  }
}

export type TradeSite = ReturnType<typeof createTradeSite>
