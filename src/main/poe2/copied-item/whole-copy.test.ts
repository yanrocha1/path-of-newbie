import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import {
  readBaseFacts,
  readTradeStats,
  readUniqueRolls,
  type TradeQuery
} from '../../../shared/poe2/trade'
import { createTradeValueDesk } from '../trade-value/trade-value-desk'
import { ad, found, openPretendSite, read } from '../trade-value/pretend-trade-site.test-support'
import { NO_LIMITS } from '../trade-value/trade-limits'
import { createTradeSite } from '../trade-value/trade-site'
import { createCopiedItemDesk } from './copied-item-desk'

const DATA = resolve(import.meta.dirname, '../../../../resources/pob-engine/pob/src/Data')
const allOf = (folder: string): string[] =>
  readdirSync(resolve(DATA, folder))
    .filter((name) => name.endsWith('.lua'))
    .map((name) => readFileSync(resolve(DATA, folder, name), 'utf8'))
const STATS = readTradeStats(readFileSync(resolve(DATA, 'TradeSiteStats.lua'), 'utf8'))
const UNIQUES = readUniqueRolls(allOf('Uniques'))
const BASES = readBaseFacts(allOf('Bases'))
const RATES: Readonly<Record<string, number>> = { exalted: 1, divine: 200, chaos: 10 }

const piece = (itemClass: string, rarity: string, name: string, ...lines: string[]): string =>
  [
    `Item Class: ${itemClass}`,
    `Rarity: ${rarity}`,
    name,
    '--------',
    'Item Level: 80',
    '--------',
    ...lines
  ].join('\n')
const RING = piece(
  'Rings',
  'Rare',
  'Doom Loop\nSapphire Ring',
  '+80 to maximum Life',
  '+35% to Fire Resistance',
  '+31% to Lightning Resistance',
  '8% increased Mana Regeneration Rate'
)
const RARE_AMULET = piece(
  'Amulets',
  'Rare',
  'Doom Whisper\nStellar Amulet',
  '+3 to Level of all Minion Skills',
  '+2 to Level of all Projectile Skills'
)
const ITEMS = {
  ring: RING,
  'ring not all understood': `${RING}\nInvented words nobody knows`,
  wand: piece(
    'Wands',
    'Rare',
    'Doom Song\nAttuned Wand',
    '60% increased Spell Damage',
    '12% increased Cast Speed',
    '40% increased Critical Hit Chance for Spells'
  ),
  'amulet with a rare line': RARE_AMULET,
  unique: piece(
    'Belts',
    'Unique',
    'Headhunter\nHeavy Belt',
    '+45 to maximum Life',
    '+30 to Strength'
  )
}

let site: Awaited<ReturnType<typeof openPretendSite>>
let clock: number
beforeEach(async () => {
  site = await openPretendSite()
  clock = Date.parse('2030-01-01T12:00:00Z')
})
afterEach(() => site.close())
const searches = (): TradeQuery[] =>
  site.asked
    .filter(({ method }) => method === 'POST')
    .map(({ body }) => (body as { query: TradeQuery }).query)

function open(opensWhole: boolean) {
  const may = { ask: true }
  const values = createTradeValueDesk({
    site: createTradeSite(site.address),
    league: 'Pretend League',
    stats: async () => STATS,
    uniques: async () => UNIQUES,
    bases: async () => BASES,
    inExalted: (currency) => RATES[currency] ?? null,
    hasOldRates: () => false,
    remember: async () => NO_LIMITS,
    save: async () => {},
    now: () => clock,
    wait: async (ms) => {
      clock += ms
    }
  })
  const seen: CopiedItemCard[] = []
  const desk = createCopiedItemDesk({
    judge: () => new Promise(() => {}),
    build: async () => null,
    inEnglish: async (text) => ({ text, missed: [] }),
    asksWorth: () => may.ask,
    isUnsought: () => !may.ask,
    opensWhole: () => opensWhole,
    worthOf: async (...asked) => (may.ask ? values.of(...asked) : undefined),
    adjustedOf: values.adjusted,
    forSaleOf: values.forSaleOf,
    changed: () => {
      const card = desk.card()
      if (card) {
        seen.push(card)
      }
    }
  })
  const until = async (isDone: (card: CopiedItemCard) => unknown): Promise<CopiedItemCard> => {
    await expect.poll(() => Boolean(isDone(desk.card()!)), { timeout: 5000 }).toBe(true)
    return desk.card()!
  }
  return { desk, may, until, seen }
}
const isAnswered = ({ worth }: CopiedItemCard): boolean =>
  worth !== undefined && worth.is !== 'looking' && worth.is !== 'queued'

const plain = [ad(5, 'exalted'), ad(5.2, 'exalted'), ad(5.5, 'exalted'), ad(5.6, 'exalted')]
/** What the site says of the first search, and of the second one when there is one. */
const ANSWERS = {
  'many for sale': [found(4, 150), read(...plain)],
  'few for sale': [found(4, 6), read(...plain)],
  'none for sale': [found(0, 0), read()]
} as const

describe.each(Object.entries(ANSWERS))('with %s', (_, [search, fetch]) => {
  it.each(Object.entries(ITEMS))(
    'a %s has the same value and the same searches in every version',
    async (_name, text) => {
      site.replies.search = search
      site.replies.fetch = fetch
      const simple = open(false)
      simple.desk.take(text)
      const { worth } = await simple.until(isAnswered)
      const asked = searches()
      expect(asked.length).toBeGreaterThanOrEqual(1)
      expect(asked.length).toBeLessThanOrEqual(2)

      clock = Date.parse('2030-01-01T12:00:00Z')
      const whole = open(true)
      whole.desk.take(text)
      const card = await whole.until(({ forSale }) => forSale !== undefined)
      expect(card).toMatchObject({ whole: true })
      const { at: _at, ...own } = card.worth as { at?: number }
      const { at: _then, ...simply } = worth as { at?: number }
      expect(own).toEqual(simply)
      expect(searches().slice(asked.length)).toEqual(asked)
      expect(card.forSale).not.toBeNull()
      expect(card.forSale!.ads).toHaveLength(card.forSale!.total === 0 ? 0 : plain.length)
      // The person's own search is another one, and none was made.
      expect(whole.seen.some(({ adjusted }) => adjusted)).toBe(false)
    }
  )
})

it('makes the second search only with few for sale, as the simple card does', async () => {
  const [search, fetch] = ANSWERS['few for sale']
  site.replies.search = search
  site.replies.fetch = fetch
  const { desk, until } = open(true)
  desk.take(RING)
  await until(({ forSale }) => forSale !== undefined)
  expect(searches()).toHaveLength(2)
})

it('the shortcut shows what the simple card came from, and asks the site nothing', async () => {
  const [search, fetch] = ANSWERS['many for sale']
  site.replies.search = search
  site.replies.fetch = fetch
  const { desk, until } = open(false)
  desk.take(RING)
  const before = await until(isAnswered)
  expect(before).not.toHaveProperty('forSale')
  desk.wholeOf(before.id)
  const { worth, forSale } = await until((card) => card.forSale !== undefined)
  expect(worth).toEqual(before.worth)
  expect(forSale).toMatchObject({ total: 150 })
  expect(searches()).toHaveLength(1)
})

it('with a value of the rare line, the list, the count and the site are of its search', async () => {
  const card = async (opensWhole: boolean): Promise<CopiedItemCard> => {
    let asked = 0
    site.replies.search = () => ((asked += 1) === 1 ? found(0) : found(4, 6))
    site.replies.fetch = read(...plain)
    const { desk, until } = open(opensWhole)
    desk.take(RARE_AMULET)
    const { id } = await until(isAnswered)
    desk.wholeOf(id)
    return until(({ forSale }) => forSale !== undefined)
  }
  const [simple, whole] = [await card(false), await card(true)]
  const [first, second] = searches()
  expect(first!.stats).toHaveLength(2)
  expect(second!.stats).toHaveLength(1)
  for (const { worth, forSale } of [simple, whole]) {
    expect(worth).toMatchObject({ is: 'range', low: 5, total: 6, search: second })
    expect(forSale).toMatchObject({ total: 6 })
    expect(forSale!.chose.map(({ key }) => key)).toEqual(['line # to level of all minion skills'])
  }
  expect(searches()).toHaveLength(4)
})

it('the search of the person leaves the value as it was', async () => {
  const [search, fetch] = ANSWERS['many for sale']
  site.replies.search = search
  site.replies.fetch = fetch
  const { desk, until } = open(true)
  desk.take(RING)
  const { id, worth } = await until(({ forSale }) => forSale !== undefined)
  site.replies.fetch = read(ad(90, 'exalted'), ad(91, 'exalted'), ad(92, 'exalted'))
  await desk.adjust(id, [{ key: 'line # to maximum life', min: 80 }])
  const card = await until(({ adjusted }) => adjusted?.found)
  expect(card.adjusted!.found!.worth).toMatchObject({ is: 'range', low: 90 })
  expect(card.worth).toEqual(worth)
})

it('what is not copied in the game opens nothing and asks nothing', async () => {
  const { desk } = open(true)
  desk.take(RING, false)
  await new Promise((done) => setTimeout(done, 20))
  expect(desk.card()).not.toHaveProperty('whole')
  expect(searches()).toEqual([])
})

it('asks nothing while the person was not told of the site, and only then once they were', async () => {
  const [search, fetch] = ANSWERS['many for sale']
  site.replies.search = search
  site.replies.fetch = fetch
  const { desk, may, until } = open(true)
  may.ask = false
  desk.take(RING)
  await new Promise((done) => setTimeout(done, 20))
  expect(desk.card()).toMatchObject({ whole: true })
  expect(searches()).toEqual([])
  may.ask = true
  desk.askHeld()
  await until(({ forSale }) => forSale)
  expect(searches()).toHaveLength(1)
})
