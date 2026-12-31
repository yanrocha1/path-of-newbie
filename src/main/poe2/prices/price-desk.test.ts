import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CURRENT_TRADE_LEAGUE } from '../../../shared/poe2/trade/trade-link'
import {
  ASK_EVERY_MS,
  COPY_ASKS_MS,
  COPY_WAIT_MS,
  createPriceDesk,
  FIRST_LOOK_MS
} from './price-desk'
import { PRICES_FILE_URL } from '../../../shared/poe2/prices'
import { fetchPriceFile, MOST_PRICE_BYTES, priceFileAddress } from './price-fetch'
import { readPriceMemory, savePriceMemory, type PriceMemory } from './price-memory'

const START = Date.parse('2030-01-01T12:00:00.000Z')
const file = (value: number, at = START): string =>
  JSON.stringify({
    formato: 1,
    liga: CURRENT_TRADE_LEAGUE,
    coletadoEm: new Date(at).toISOString(),
    itens: [{ nome: 'Pretend Edge', base: 'Pretend Axe', valor: value, moeda: 'divine' }]
  })

describe('the price desk', () => {
  beforeEach(() => void vi.useFakeTimers({ now: START }))
  afterEach(() => void vi.useRealTimers())

  function open(fetchFile: (() => Promise<string>) | null, kept?: PriceMemory) {
    const memory = { current: kept ?? { askedAt: null, file: null } }
    const changed = vi.fn()
    const remember = vi.fn(async () => memory.current)
    const desk = createPriceDesk({
      fetchFile,
      remember,
      save: async (next) => void (memory.current = next),
      changed
    })
    desk.start()
    return { desk, changed, memory, remember, price: () => desk.of('Pretend Edge', 'Pretend Axe') }
  }

  it('asks once an hour, also when it fails, and keeps the last good file', async () => {
    const answers = [file(3), 'broken', new Error('no network'), file(5, START + 3 * ASK_EVERY_MS)]
    const fetchFile = vi.fn(async () => {
      const next = answers.shift()!
      if (next instanceof Error) {
        throw next
      }
      return next
    })
    const { price, changed, memory } = open(fetchFile)
    expect(price()).toBeNull()
    await vi.advanceTimersByTimeAsync(FIRST_LOOK_MS)
    expect(price()).toMatchObject({ amount: 3 })
    await vi.advanceTimersByTimeAsync(ASK_EVERY_MS - 60_000)
    expect(fetchFile).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(ASK_EVERY_MS + 120_000)
    expect(fetchFile).toHaveBeenCalledTimes(3)
    expect(price()).toMatchObject({ amount: 3 })
    expect(memory.current.file).toBe(file(3))
    await vi.advanceTimersByTimeAsync(ASK_EVERY_MS)
    expect(fetchFile).toHaveBeenCalledTimes(4)
    expect(price()).toMatchObject({ amount: 5 })
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('takes the number off by itself after 48 hours without news', async () => {
    const kept = { askedAt: START, file: file(3) }
    const { price, desk, changed } = open(() => Promise.reject(new Error('gone')), kept)
    expect(await desk.get()).toMatchObject({ is: 'ready' })
    await vi.advanceTimersByTimeAsync(49 * ASK_EVERY_MS)
    expect(price()).toEqual({ is: 'old' })
    expect(changed).toHaveBeenLastCalledWith({ is: 'old' })
  })

  it('opened again within the hour, uses what was kept and asks nobody', async () => {
    const fetchFile = vi.fn(async () => file(9))
    const { price } = open(fetchFile, { askedAt: START - ASK_EVERY_MS / 2, file: file(3) })
    await vi.advanceTimersByTimeAsync(FIRST_LOOK_MS)
    expect(fetchFile).not.toHaveBeenCalled()
    expect(price()).toMatchObject({ amount: 3 })
  })

  it('reads the file again for a copy, once and only when the last time was 15 minutes ago', async () => {
    let answer = (_file: string): void => {}
    const fetchFile = vi.fn(() => new Promise<string>((done) => (answer = done)))
    const kept = { askedAt: START - COPY_ASKS_MS + 1000, file: file(3) }
    const { desk, price } = open(fetchFile, kept)
    await vi.advanceTimersByTimeAsync(0)
    expect(desk.forCopy()).toBeNull()
    await vi.advanceTimersByTimeAsync(1000)
    const [coming, other] = [desk.forCopy()!, desk.forCopy()!]
    expect(fetchFile).toHaveBeenCalledTimes(1)
    const soon = vi.fn()
    void coming.soon.then(soon)
    await vi.advanceTimersByTimeAsync(COPY_WAIT_MS - 1)
    expect(soon).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    // It takes long: the copy is answered with what there was, and the new one comes after.
    expect(soon).toHaveBeenCalled()
    expect(price()).toMatchObject({ amount: 3 })
    answer(file(5))
    await Promise.all([coming.done, other.done])
    expect(price()).toMatchObject({ amount: 5 })
    expect(desk.forCopy()).toBeNull()
    await vi.advanceTimersByTimeAsync(ASK_EVERY_MS / 2)
    expect(fetchFile).toHaveBeenCalledTimes(1)
  })

  it('a copy that finds no network keeps the old file, and the next asks only 15 minutes later', async () => {
    const fetchFile = vi.fn(() => Promise.reject(new Error('no network')))
    const { desk, price } = open(fetchFile, { askedAt: START - COPY_ASKS_MS, file: file(3) })
    await vi.advanceTimersByTimeAsync(0)
    await desk.forCopy()!.soon
    expect(price()).toMatchObject({ amount: 3 })
    expect(desk.forCopy()).toBeNull()
    await vi.advanceTimersByTimeAsync(COPY_ASKS_MS)
    expect(desk.forCopy()).not.toBeNull()
    expect(fetchFile).toHaveBeenCalledTimes(2)
  })

  it('without an address asks nobody, reads nothing and says nothing', async () => {
    const { desk, changed, remember } = open(null, { askedAt: null, file: file(3) })
    await vi.advanceTimersByTimeAsync(3 * ASK_EVERY_MS)
    expect(await desk.get()).toEqual({ is: 'off' })
    expect(changed).not.toHaveBeenCalled()
    expect(remember).not.toHaveBeenCalled()
  })
})

describe('the question', () => {
  const REAL = 'https://prices.invalid/unicos.json'

  it('is for our own open repository, never for where the prices come from', () => {
    expect(PRICES_FILE_URL).toBe(
      'https://raw.githubusercontent.com/yanrocha1/path-of-newbie/precos-no-ar/unicos.json'
    )
  })
  const signal = new AbortController().signal

  it('goes only to the real address in an installed app, and a hidden test copy asks nobody', () => {
    const pretend = { POE2_PRETEND_PRICES_FILE: 'http://127.0.0.1:9000/x.json' }
    expect(priceFileAddress(true, pretend, REAL)).toBe(REAL)
    expect(priceFileAddress(false, pretend, REAL)).toBe('http://127.0.0.1:9000/x.json')
    expect(priceFileAddress(false, { POE2_PRETEND_PRICES_FILE: 'https://a.b/' }, REAL)).toBeNull()
    expect(priceFileAddress(false, { ORCA_BACKGROUND_LAUNCH: '1' }, REAL)).toBeNull()
    expect(priceFileAddress(true, {}, null)).toBeNull()
  })

  it('takes nothing of the person and follows nobody elsewhere', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response('{}'))
    expect(await fetchPriceFile(REAL, signal, fetchFn)).toBe('{}')
    const [address, options] = fetchFn.mock.calls[0]
    expect(address).toBe(REAL)
    expect(options).toMatchObject({ redirect: 'error', credentials: 'omit' })
    expect(options?.headers).toEqual({
      'User-Agent': 'PathOfNewbie',
      Accept: 'application/json, text/plain'
    })
  })

  it('refuses an error page and a file too large', async () => {
    for (const answer of [
      new Response('no', { status: 404 }),
      new Response('x'.repeat(MOST_PRICE_BYTES + 1))
    ]) {
      await expect(
        fetchPriceFile(REAL, signal, (async () => answer) as unknown as typeof fetch)
      ).rejects.toThrow(/price file/)
    }
  })
})

it('what is kept survives, and a broken one is as none', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'poe2-precos-'))
  try {
    expect(await readPriceMemory(folder)).toEqual({ askedAt: null, file: null })
    await savePriceMemory(folder, { askedAt: 5, file: 'x' })
    expect(await readPriceMemory(folder)).toEqual({ askedAt: 5, file: 'x' })
    const path = join(folder, 'poe2-prices.json')
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ askedAt: 5, file: 'x' })
    await writeFile(path, '{')
    expect(await readPriceMemory(folder)).toEqual({ askedAt: null, file: null })
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})
