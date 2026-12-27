import { PRICES_FILE_URL } from '../../../shared/poe2/prices'

export const MOST_PRICE_BYTES = 512 * 1024
const PATIENCE_MS = 20_000

/** The address to ask, or null to ask nobody. An installed app has only the real one. A test copy may
 *  be given a pretend one of this same PC, and one that runs hidden never asks the real one. */
export function priceFileAddress(
  isPackaged: boolean,
  env: NodeJS.ProcessEnv,
  real: string | null = PRICES_FILE_URL
): string | null {
  if (isPackaged) {
    return real
  }
  const pretend = env.POE2_PRETEND_PRICES_FILE
  if (pretend) {
    return /^http:\/\/127\.0\.0\.1:\d+\//.test(pretend) ? pretend : null
  }
  return env.ORCA_BACKGROUND_LAUNCH === '1' ? null : real
}

/** Reads our file, whole and the same for everyone: nothing of the person, of their build nor of this
 *  PC goes with the question. A redirect is not followed. */
export async function fetchPriceFile(
  address: string,
  signal: AbortSignal,
  fetchFn: typeof fetch = globalThis.fetch
): Promise<string> {
  const response = await fetchFn(address, {
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(PATIENCE_MS)]),
    headers: { 'User-Agent': 'PathOfNewbie', Accept: 'application/json, text/plain' }
  })
  const reader = response.body?.getReader()
  if (!response.ok || !reader) {
    await reader?.cancel().catch(() => undefined)
    throw new Error(`the price file answered ${response.status}`)
  }
  const chunks: Uint8Array[] = []
  let total = 0
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    total += part.value.byteLength
    if (total > MOST_PRICE_BYTES) {
      await reader.cancel().catch(() => undefined)
      throw new Error('the price file is too large')
    }
    chunks.push(part.value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}
