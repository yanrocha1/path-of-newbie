import {
  inExalted,
  priceOfPile,
  priceOfStack,
  priceOfUnique,
  pricesNow,
  readPriceFile,
  worthOne,
  type ItemPrice,
  type PriceList,
  type Prices
} from '../../../shared/poe2/prices'
import type { PriceMemory } from './price-memory'

export const FIRST_LOOK_MS = 20_000
export const NEXT_LOOK_MS = 60_000
export const ASK_EVERY_MS = 60 * 60_000
const OLD_RATES_MS = 24 * 60 * 60_000

/** Keeps the prices of uniques: asks for our file at most once an hour, also when it fails, and holds
 *  the last good one until it is too old to show. */
export function createPriceDesk(outside: {
  /** Null while there is no address, or in a copy that may ask nobody. */
  readonly fetchFile: ((signal: AbortSignal) => Promise<string>) | null
  readonly remember: () => Promise<PriceMemory>
  readonly save: (memory: PriceMemory) => Promise<void>
  readonly changed: (prices: Prices) => void
  readonly now?: () => number
}) {
  const { fetchFile } = outside
  const now = outside.now ?? Date.now
  const stop = new AbortController()
  let memory: PriceMemory = { askedAt: null, file: null }
  let list: PriceList | null = null
  let told: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const prices = (): Prices => pricesNow(list, now())

  function tell(): void {
    const next = prices()
    const said = next.is === 'ready' ? `${next.at}` : next.is
    if (said !== told) {
      told = said
      outside.changed(next)
    }
  }

  async function keep(change: Partial<PriceMemory>): Promise<void> {
    memory = { ...memory, ...change }
    await outside
      .save(memory)
      .catch((error: unknown) => console.warn('[poe2] the prices were not kept', error))
  }

  async function look(): Promise<void> {
    const { askedAt } = memory
    const isDue = askedAt === null || askedAt > now() || now() - askedAt >= ASK_EVERY_MS
    if (fetchFile && isDue) {
      // Kept before the question, so a failure also waits for the next hour.
      await keep({ askedAt: now() })
      try {
        const file = await fetchFile(stop.signal)
        const read = readPriceFile(file)
        if (read) {
          list = read
          await keep({ file })
        }
      } catch {
        // The last good file goes on until it is too old.
      }
    }
    tell()
  }

  function lookLater(ms: number): void {
    timer = setTimeout(() => {
      void look().finally(() => {
        if (!stop.signal.aborted) {
          lookLater(NEXT_LOOK_MS)
        }
      })
    }, ms)
    timer.unref?.()
  }

  // A copy kept from another day says nothing once there is no address.
  const ready = fetchFile
    ? outside.remember().then((kept) => {
        memory = kept
        list = kept.file === null ? null : readPriceFile(kept.file)
      })
    : Promise.resolve()

  return {
    start(): void {
      if (fetchFile) {
        void ready.then(() => lookLater(FIRST_LOOK_MS))
      }
    },
    stop(): void {
      clearTimeout(timer)
      stop.abort()
    },
    /** What is known already; the file is not looked for. */
    now: prices,
    async get(): Promise<Prices> {
      await ready
      return prices()
    },
    of: (name: string, base: string): ItemPrice | null => priceOfUnique(prices(), name, base),
    ofStack: (text: string): ItemPrice | null => priceOfStack(prices(), text, now()),
    /** By its name in English. */
    ofPile: (name: string): ItemPrice | null => priceOfPile(prices(), [name], now()),
    /** Of what comes in piles, all that one alone is worth an exalted or more. */
    worthOne: async (): Promise<ReturnType<typeof worthOne>> => {
      await ready
      return worthOne(prices())
    },
    inExalted: (currency: string): number | null => inExalted(prices(), currency),
    /** They are of another day, and coins move from one to the next. */
    hasOldRates: (): boolean => list !== null && now() - list.at > OLD_RATES_MS
  }
}

export type PriceDesk = ReturnType<typeof createPriceDesk>
