import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import real from '../../../shared/poe2/trade-tools/real-trade-ad.test-fixture.json'
import { KEPT_ADS_MS, MOST_KEPT_ADS, keptWith, type KeptAd } from '../../../shared/poe2/price-curve'
import { createKeptAdsDesk } from './kept-ads-desk'

const NOW = Date.parse('2026-12-29T12:00Z')
let folder = ''
let now = NOW
let divine: number | null = 360
const desk = (league = 'Pretend League') =>
  createKeptAdsDesk({
    folder: () => folder,
    league,
    now: () => now,
    inExalted: (currency) => (currency === 'exalted' ? 1 : currency === 'divine' ? divine : null)
  })
const file = () => join(folder, 'poe2-seen-ads.json')
const saved = async (): Promise<{ ads: KeptAd[] }> => JSON.parse(await readFile(file(), 'utf8'))

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'seen-ads-'))
  ;[now, divine] = [NOW, 360]
})
afterEach(() => rm(folder, { recursive: true, force: true }))

it('keeps what the piece is and the rates of the hour, and nothing of who sells it', async () => {
  await desk().keep({ result: [real] })
  const text = await readFile(file(), 'utf8')
  expect(text).not.toMatch(/SomeSeller|left out|ffffffff|Pretend Grip/)
  const { ads } = await saved()
  expect(ads).toHaveLength(1)
  expect(ads[0]).toMatchObject({
    at: NOW,
    posted: Date.parse('2026-12-24T06:33:36Z'),
    amount: 20,
    currency: 'exalted',
    rate: 1,
    divine: 360,
    kind: 'gloves',
    base: 'Elegant Wraps',
    ev: 200,
    es: 61
  })
  expect(ads[0]!.lines).toContainEqual(['+43% to Cold Resistance', 'S1'])
  expect(ads[0]!.lines).toContainEqual(['Gain 75 Life per enemy killed', 'S1'])
})

it('keeps each piece once after a restart, with its last price', async () => {
  await desk().keep({ result: [real] })
  now += 60 * 60_000
  divine = 400
  const cheaper = {
    ...real,
    listing: { ...real.listing, price: { amount: 5, currency: 'divine' } }
  }
  await desk().keep({ result: [cheaper] })
  expect((await saved()).ads.map(({ amount, rate }) => [amount, rate])).toEqual([[5, 400]])
})

it('forgets another league, a damaged file and what is old, and stops at its size', async () => {
  await desk().keep({ result: [real] })
  const other = { ...real, item: { ...real.item, ilvl: 70 } }
  await desk('Next League').keep({ result: [other] })
  expect((await saved()).ads.map(({ itemLevel }) => itemLevel)).toEqual([70])
  await writeFile(file(), '{ "version": 1, "ads": [')
  await desk().keep({ result: [real] })
  const one = (await saved()).ads[0]!
  expect(one.itemLevel).toBe(84)
  expect(keptWith([one], [], NOW + KEPT_ADS_MS + 1)).toEqual([])
  const many = Array.from({ length: MOST_KEPT_ADS + 5 }, (_, es) => ({ ...one, es, at: NOW + es }))
  const kept = keptWith([], many, NOW)
  expect(kept).toHaveLength(MOST_KEPT_ADS)
  expect(kept[0]!.es).toBe(MOST_KEPT_ADS + 4)
})

it('keeps nothing that nobody could price later, and lets the copy go on', async () => {
  divine = null
  await desk().keep({ result: [real] })
  await desk().keep('not an answer')
  await expect(readFile(file())).rejects.toThrow()
})

it('says so when what was seen could not be erased, and goes on after it', async () => {
  const one = desk()
  await mkdir(file())
  await expect(one.erase()).rejects.toThrow()
  await rm(file(), { recursive: true })
  await one.keep({ result: [real] })
  await one.erase()
  await expect(readFile(file())).rejects.toThrow()
})
