import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { ItemPrice } from '../../../shared/poe2/prices'
import {
  CURRENT_TRADE_LEAGUE,
  readTradeStats,
  type CopiedWorth,
  type TradeQuery
} from '../../../shared/poe2/trade'
import { NO_LIMITS } from '../trade-value/trade-limits'
import { createTradeValueDesk } from '../trade-value/trade-value-desk'
import type { WorthOf } from './asking-worth'
import { NOTHING } from './copied-result'
import { createLastValues } from './last-values-desk'

const FILE = 'poe2-last-values.json'
const HOUR = 3_600_000
const START = Date.parse('2026-12-24T12:00:00Z')
const search: TradeQuery = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
}

const range = (low: number, league = CURRENT_TRADE_LEAGUE): CopiedWorth => ({
  is: 'range',
  low,
  high: low + 1,
  currency: 'exalted',
  trust: 'high',
  why: 'many-near',
  sellers: 9,
  total: 20,
  at: clock,
  league,
  search
})
const average = (amount: number): ItemPrice => ({
  is: 'price',
  amount,
  currency: 'exalted',
  uncertain: false,
  at: START,
  league: CURRENT_TRADE_LEAGUE
})

let copies = 0
const card = (name: string, more: Partial<CopiedItemCard> = {}): CopiedItemCard => ({
  id: `copy-${(copies += 1)}`,
  head: { name, base: 'Sapphire Ring', kind: 'ring', rarity: 'rare', unusable: false },
  text: `Item Class: Rings\nRarity: Rare\n${name}\nSapphire Ring\n--------\n+55 to maximum Life`,
  missed: [],
  result: null,
  ...more
})

let folder: string
let clock: number
let asksSite: boolean
/** Each question to the site waits here until the test answers it. */
let asked: { signal: AbortSignal; tell: (worth: CopiedWorth) => void; end: () => void }[]
let price: ItemPrice | null

const open = async (worthOf?: WorthOf) => {
  // Its own: a write still on its way never lands in the folder of the next test.
  const own = folder
  const desk = createLastValues({
    folder: () => own,
    asksSite: () => asksSite,
    worthOf:
      worthOf ??
      ((_text, signal, tell) =>
        new Promise((end) => asked.push({ signal, tell, end: () => end() }))),
    priceOf: () => price,
    changed: () => {},
    now: () => clock
  })
  await desk.load()
  return desk
}
type Desk = Awaited<ReturnType<typeof open>>
const names = (desk: Desk) => desk.state().values.map((one) => one.card.head.name)
const saved = async (): Promise<string> => readFile(path.join(folder, FILE), 'utf8')
/** What the next start of the app finds, once the last write is done: each one tries for two seconds
 *  while Windows holds the file. */
const reopened = async (is: (desk: Desk) => void): Promise<void> =>
  vi.waitFor(async () => is(await open()), { timeout: 10_000 })

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-last-'))
  clock = START
  asksSite = true
  asked = []
  price = null
})
afterEach(async () => {
  vi.restoreAllMocks()
  // The last write may still be on its way.
  await rm(folder, { recursive: true, force: true, maxRetries: 5 })
})

it('keeps the ten latest of twelve copies in a row, the latest first, also in the next start', async () => {
  const desk = await open()
  for (let at = 1; at <= 12; at += 1) {
    const one = card(`Ring ${at}`)
    desk.note(one)
    desk.note({ ...one, worth: { is: 'looking', search } })
    desk.note({ ...one, worth: range(at) })
  }
  const ten = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3].map((at) => `Ring ${at}`)
  expect(names(desk)).toEqual(ten)
  await reopened((again) => expect(names(again)).toEqual(ten))
})

it('keeps nothing of an item without a value', async () => {
  const desk = await open()
  for (const is of ['looking', 'queued', 'none', 'no-price', 'failed', 'league'] as const) {
    desk.note(card('Ring', { worth: { is, search } }))
  }
  desk.note(card('Ring', { worth: { is: 'stopped', until: clock + HOUR, search } }))
  desk.note(card('Ring', { price: { is: 'old' } }))
  expect(desk.state().values).toEqual([])
  expect(await readdir(folder)).toEqual([])
})

it('has the same item once, and the average of a name never takes the place of a value', async () => {
  const desk = await open()
  desk.note(card('First', { worth: range(3) }))
  desk.note(card('Second', { worth: range(5) }))
  clock += HOUR
  desk.note(card('First', { worth: range(8) }))
  expect(names(desk)).toEqual(['First', 'Second'])
  expect(desk.state().values[0]).toMatchObject({ at: clock, card: { worth: { low: 8 } } })
  clock += HOUR
  desk.note(card('First', { price: average(1), worth: { is: 'failed', search } }))
  expect(desk.state().values[0]).toMatchObject({ at: clock - HOUR, card: { worth: { low: 8 } } })
})

it('gets the answer that comes after the value, and not what was only of that moment', async () => {
  const desk = await open()
  const one = card('Ring', { teach: true, worth: range(3) })
  desk.note(one)
  const result = { answer: 'better' } as CopiedItemCard['result']
  desk.note({ ...one, result })
  desk.note({ ...one, result: null })
  const kept = { is: 'not-kept', why: 'failed' } as const
  desk.note({ ...one, kept, result: { answer: 'same' } as CopiedItemCard['result'] })
  expect(desk.state().values[0]!.card.result).toBe(result)
  expect(desk.state().values[0]!.card).not.toHaveProperty('teach')
  expect(desk.state().values[0]!.card).not.toHaveProperty('kept')
})

it('goes by the order of the copies when the clock of the PC is changed', async () => {
  const desk = await open()
  desk.note(card('Before', { worth: range(1) }))
  clock -= 900 * HOUR
  desk.note(card('Clock back', { worth: range(2) }))
  clock += 9000 * HOUR
  desk.note(card('Clock ahead', { price: average(2) }))
  await reopened((again) => expect(names(again)).toEqual(['Clock ahead', 'Clock back', 'Before']))
})

it('keeps the league of each, and looks again only for one of this league', async () => {
  const desk = await open()
  const old = card('Old', { worth: range(1, 'Pretend League') })
  desk.note(old)
  desk.note(card('Old', { price: average(4) }))
  expect(desk.state().values.map(({ league }) => league)).toEqual([CURRENT_TRADE_LEAGUE])
  const other = card('Other', { worth: range(1, 'Pretend League') })
  desk.note(other)
  await desk.searchAgain(other.id)
  expect(asked).toEqual([])
  await reopened((again) => expect(again.state().values[0]!.league).toBe('Pretend League'))
})

it('asks the site only on a press, once at a time, and never with it turned off', async () => {
  const desk = await open()
  const one = card('Ring', { worth: range(3) })
  desk.note(one)
  await open()
  expect(asked).toEqual([])
  asksSite = false
  await desk.searchAgain(one.id)
  await desk.searchAgain('another')
  expect(asked).toEqual([])
  asksSite = true
  const pressed = [desk.searchAgain(one.id), desk.searchAgain(one.id)]
  expect(asked).toHaveLength(1)
  clock += HOUR
  asked[0]!.tell(range(9))
  asked[0]!.end()
  await Promise.all(pressed)
  expect(desk.state()).toMatchObject({
    again: null,
    values: [{ at: clock, card: { worth: { low: 9 } } }]
  })
  // The card still on the screen has the value of before.
  desk.note({ ...one, result: { answer: 'better' } as CopiedItemCard['result'] })
  expect(desk.state().values[0]).toMatchObject({ card: { worth: { low: 9 } } })
})

it('lets the search go when the person turns the site off', async () => {
  const desk = await open()
  const one = card('Ring', { worth: range(3) })
  desk.note(one)
  const pressed = desk.searchAgain(one.id)
  desk.stop()
  expect(asked[0]!.signal.aborted).toBe(true)
  asked[0]!.tell(range(9))
  asked[0]!.end()
  await pressed
  expect(desk.state()).toMatchObject({ again: null, values: [{ card: { worth: { low: 3 } } }] })
})

it.each([
  ['the site is down', { is: 'failed', ofSite: false }, 'failed'],
  ['the site refuses', { is: 'refused' }, 'stopped']
] as const)('says why and keeps the old value and its date when %s', async (_name, answer, is) => {
  const site = { search: vi.fn(async () => answer as never), read: vi.fn(), ads: vi.fn() }
  const values = createTradeValueDesk({
    site,
    league: CURRENT_TRADE_LEAGUE,
    stats: async () =>
      readTradeStats('{ ["id"] = "explicit.stat_1", ["text"] = "# to maximum Life" }'),
    uniques: async () => new Map() as never,
    inExalted: () => 1,
    hasOldRates: () => false,
    remember: async () => NO_LIMITS,
    save: async () => {},
    now: () => clock,
    wait: async () => {}
  })
  const desk = await open(values.of)
  const text =
    'Item Class: Rings\nRarity: Rare\nRing\nSapphire Ring\n--------\nItem Level: 80\n--------\n+55 to maximum Life'
  const one = card('Ring', { text, worth: range(3) })
  desk.note(one)
  clock += HOUR
  await desk.searchAgain(one.id)
  await desk.searchAgain(one.id)
  expect(site.search).toHaveBeenCalledOnce()
  expect(desk.state()).toMatchObject({
    again: { id: one.id, busy: false, worth: { is } },
    values: [{ at: START, card: { worth: { low: 3 } } }]
  })
})

it('takes from our file what is always the same, without asking the site', async () => {
  const desk = await open()
  const gem = card('Gem', { price: average(3) })
  desk.note(gem)
  clock += 30 * HOUR
  price = average(6)
  await desk.searchAgain(gem.id)
  expect(asked).toEqual([])
  expect(desk.state()).toMatchObject({ again: null, values: [{ at: clock, card: { price } }] })
})

it('of a unique with only the average of its name, takes the average of today', async () => {
  const desk = await open()
  const { head } = card('Unique')
  const one = card('Unique', { price: average(3), head: { ...head, rarity: 'unique' } })
  desk.note(one)
  clock += 30 * HOUR
  price = average(6)
  const pressed = desk.searchAgain(one.id)
  asked[0]!.end()
  await pressed
  expect(desk.state()).toMatchObject({
    again: null,
    values: [{ at: clock, card: { price: { amount: 6 } } }]
  })
})

it('forgets them all, also what is still on the screen or being looked for', async () => {
  const desk = await open()
  const one = card('Ring', { worth: range(3) })
  desk.note(one)
  const pressed = desk.searchAgain(one.id)
  expect(await desk.forget()).toBe(true)
  asked[0]!.tell(range(9))
  asked[0]!.end()
  await pressed
  desk.note({ ...one, result: { answer: 'better' } as CopiedItemCard['result'] })
  expect(desk.state()).toEqual({ values: [], again: null })
  expect(await readdir(folder)).toEqual([])
  expect((await open()).state().values).toEqual([])
  desk.note(card('Later', { worth: range(4) }))
  expect(names(desk)).toEqual(['Later'])
})

it('never says they are gone while the ads they came from may still be on the disk', async () => {
  const desk = createLastValues({
    folder: () => folder,
    asksSite: () => true,
    worthOf: null,
    priceOf: () => null,
    forgetSeen: () => Promise.reject(new Error('held')),
    changed: () => {}
  })
  expect(await desk.forget()).toBe(false)
})

it('opens with any damaged file, and keeps what is whole in it', async () => {
  const desk = await open()
  desk.note(card('Whole', { worth: range(3) }))
  desk.note(card('Priced', { price: average(3) }))
  await vi.waitFor(async () => expect(await saved()).toContain('Priced'), 10_000)
  const whole = await saved()
  const broken = [
    '',
    'null',
    '[]',
    '{"values":7}',
    '{"values":[null,1,"x",{}]}',
    whole.slice(0, -40)
  ]
  for (const text of [...broken, '\u0000\u0000']) {
    await writeFile(path.join(folder, FILE), text)
    expect((await open()).state().values).toEqual([])
  }
  const read = JSON.parse(whole)
  read.values[0].card.price.amount = 'three'
  read.values[1].card.result = { answer: 'better', reasons: [{ is: 'number' }] }
  await writeFile(path.join(folder, FILE), JSON.stringify(read))
  const left = await open()
  expect(names(left)).toEqual(['Whole'])
  expect(left.state().values[0]!.card.result).toBeNull()
})

it('opens the values an older version kept, and the three coins of now', async () => {
  const desk = await open()
  const also = [
    { low: 36, high: 60, currency: 'chaos' },
    { low: 720, high: 1200, currency: 'exalted' }
  ] as const
  desk.note(card('Now', { worth: { ...range(3), currency: 'divine', also } as CopiedWorth }))
  desk.note(card('Older', { worth: { ...range(3), currency: 'divine' } as CopiedWorth }))
  desk.note(card('Cheap', { price: average(3) }))
  await vi.waitFor(async () => expect(await saved()).toContain('Cheap'), 10_000)
  const read = JSON.parse(await saved())
  read.values[0].card.price.amount = null
  read.values[1].card.worth.exalted = { low: 720, high: 1200 }
  await writeFile(path.join(folder, FILE), JSON.stringify(read))
  const [cheap, older, now] = (await open()).state().values
  expect(cheap!.card.price).toMatchObject({ amount: null })
  expect(older!.card.worth).toMatchObject({ low: 3, currency: 'divine', also: [also[1]] })
  expect(older!.card.worth).not.toHaveProperty('exalted')
  expect(now!.card.worth?.also).toEqual(also)
})

it('forgets a value an older version took from who has to be met, and keeps the rest of the item', async () => {
  const desk = await open()
  const serves = { className: 'lich', isAnother: false, gain: null, ready: true } as const
  desk.note(card('Belt', { worth: range(1) }))
  desk.note(card('Priced', { worth: range(1), price: average(9) }))
  desk.note(card('Of use', { worth: range(1), serves }))
  desk.note(card('Of now', { worth: range(22) }))
  await vi.waitFor(async () => expect(await saved()).toContain('Of now'), 10_000)
  const read = JSON.parse(await saved())
  for (const { card: old } of read.values.slice(1)) {
    old.worth.search.status.option = 'available'
  }
  await writeFile(path.join(folder, FILE), JSON.stringify(read))
  const left = (await open()).state().values
  expect(left.map((one) => [one.card.head.name, one.card.worth?.low])).toEqual([
    ['Of now', 22],
    ['Of use', undefined],
    ['Priced', undefined]
  ])
  expect(left[2]!.card.price?.amount).toBe(9)
})

it('opens again an answer that tells the level of the item and not of the person', async () => {
  const desk = await open()
  const reasons = [{ is: 'level', asks: 39, has: null }] as const
  const result = { ...NOTHING, answer: 'better', why: null, reasons } as const
  desk.note(card('Doom Loop', { worth: range(3), result }))
  await vi.waitFor(async () => expect(await saved()).toBeTruthy(), 10_000)
  expect((await open()).state().values[0]?.card.result).toEqual(result)
})

it('keeps an item that serves another build, also with no value and with its card gone', async () => {
  const desk = await open()
  const serves = {
    className: 'lich',
    isAnother: false,
    gain: { what: 'damage', percent: 12 },
    ready: true
  } as const
  const one = card('Doom Song', { worth: { is: 'none', search } })
  desk.note(one)
  desk.note(null)
  desk.noteLate({ ...one, among: [], serves })
  // A value it had stays, and measured again for another person it says nothing of the build of before.
  const two = card('Other Song', { worth: range(5) })
  desk.note(two)
  desk.noteLate({ ...two, serves })
  desk.note({ ...two, result: { ...NOTHING, answer: 'better', why: null } })
  expect(names(desk)).toEqual(['Other Song', 'Doom Song'])
  await vi.waitFor(async () => expect(await saved()).toContain('"answer":"better"'), 10_000)
  const [other, doom] = (await open()).state().values
  expect(other!.card).not.toHaveProperty('serves')
  expect(doom).toMatchObject({ at: START, league: CURRENT_TRADE_LEAGUE, card: { serves } })
  expect(doom!.card).not.toHaveProperty('among')

  // What names nobody the app knows is not shown.
  const read = JSON.parse(await saved())
  read.values[1].card.serves.className = 'My Character'
  await writeFile(path.join(folder, FILE), JSON.stringify(read))
  expect(names(await open())).toEqual(['Other Song'])
})
