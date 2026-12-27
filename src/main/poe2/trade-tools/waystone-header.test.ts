import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readTradeStats, type TradeQuery } from '../../../shared/poe2/trade'
import { offerIn, readStatTexts } from '../../../shared/poe2/trade-tools'
import { openPretendSite } from '../trade-value/pretend-trade-site.test-support'
import { NO_LIMITS, type TradeLimits } from '../trade-value/trade-limits'
import { createTradeSite } from '../trade-value/trade-site'
import { createTradeTurns } from '../trade-value/trade-turns'
import { createTradeValueDesk } from '../trade-value/trade-value-desk'
import { idOf, market, type PretendItem } from './pretend-market.test-support'
import { createTradeTools } from './trade-tools'

const STATS = readFileSync(
  join(import.meta.dirname, '../../../../resources/pob-engine/pob/src/Data/TradeSiteStats.lua'),
  'utf8'
)
let site: Awaited<ReturnType<typeof openPretendSite>>
let clock: number
beforeEach(async () => {
  site = await openPretendSite()
  clock = Date.parse('2030-01-01T12:00:00Z')
})
afterEach(() => site.close())

function open() {
  let saved: TradeLimits = NO_LIMITS
  const outside = {
    site: createTradeSite(site.address),
    league: 'Pretend League',
    remember: async () => saved,
    save: async (limits: TradeLimits) => {
      saved = limits
    },
    now: () => clock,
    wait: async (ms: number) => {
      clock += ms
    }
  }
  const known = {
    stats: async () => readTradeStats(STATS),
    uniques: async () => new Map(),
    inExalted: (currency: string) => ({ exalted: 1, divine: 200 })[currency] ?? null,
    hasOldRates: () => false
  }
  const turns = createTradeTurns(outside)
  const run = createTradeTools({
    turns,
    texts: async () => readStatTexts(STATS),
    value: createTradeValueDesk({ ...outside, ...known }, turns),
    ...known
  })
  return (args: object, tool = 'find_items_for_sale') => run(tool, args)
}
const waystone = (one: number, amount: number, pack: number, rarity = 20): PretendItem => ({
  id: idOf(one),
  name: 'Pretend Route',
  base: 'Waystone (Tier 15)',
  amount,
  header: {
    map_packsize: ['[PackSize|Pack Size]', pack],
    map_iir: ['Item Rarity', rarity],
    map_bonus: ['Waystone Drop Chance', 45]
  },
  lines: []
})
const sell = (...items: PretendItem[]) => {
  const { search, fetch } = market(items)
  Object.assign(site.replies, { search, fetch })
}
const searches = (): TradeQuery[] =>
  site.asked
    .filter(({ method }) => method === 'POST')
    .map(({ body }) => (body as { query: TradeQuery }).query)
const T15 = { piece: 'waystone', tier: 15 }
const PACK = '#% increased Pack Size in Map'

describe('what a waystone shows above its lines', () => {
  it('is asked for by the filters of the site, and told with each', async () => {
    sell(waystone(1, 1, 10), waystone(2, 2, 30))
    const { text } = await open()({ ...T15, min_pack_size: 25 })
    expect(searches()[0]).toMatchObject({
      type: 'Waystone (Tier 15)',
      stats: [{ filters: [] }],
      filters: { map_filters: { filters: { map_packsize: { min: 25 } } } }
    })
    expect(text).toContain('1 for sale')
    expect(text).toContain('Pack Size: +30%; Item Rarity: +20%; Waystone Drop Chance: +45%')
  })

  it.each([
    [{ line: PACK, min: 20 }, { map_packsize: { min: 20 } }],
    [{ line: PACK }, { map_packsize: { min: 1 } }],
    [{ line: 'Pack Size: +25%' }, { map_packsize: { min: 25 } }],
    [{ line: PACK, min: 5, max: 40 }, { map_packsize: { min: 5, max: 40 } }],
    [{ line: '15% increased Rarity of Items found in Map' }, { map_iir: { min: 15 } }],
    [{ line: 'Map has #% increased Monster Rarity', min: 9 }, { map_rare_monsters: { min: 9 } }],
    [{ line: 'Monster Effectiveness', min: 9 }, { map_magic_monsters: { min: 9 } }],
    [{ line: 'Revives Available: 3' }, { map_revives: { min: 3 } }],
    [{ line: '#% increased Quantity of Waystones found in Map' }, { map_bonus: { min: 1 } }]
  ])('never goes as a line: %j', async (line, filters) => {
    sell()
    await open()({ ...T15, lines: [line] })
    expect(searches()[0]!.stats).toEqual([{ type: 'and', filters: [] }])
    expect(searches()[0]!.filters.map_filters).toEqual({ filters })
  })

  it('stays a line of a tablet, and of what only sounds like it', async () => {
    sell()
    const run = open()
    await run({ piece: 'tablet', mechanic: 'breach', lines: [PACK] })
    clock += 60_000
    await run({ ...T15, lines: ['Breaches in Map have #% increased Pack Size'] })
    for (const { stats, filters } of searches()) {
      expect(stats[0]!.filters).toHaveLength(1)
      expect(filters).not.toHaveProperty('map_filters')
    }
  })

  it.each([
    [{ ...T15, lines: ['#% reduced Pack Size in Map'] }, '"min_pack_size"'],
    [{ ...T15, without: [PACK] }, 'cannot go in "without"'],
    [{ ...T15, min_pack_size: 30, lines: [{ line: PACK, max: 10 }] }, 'is above the most'],
    [{ piece: 'tablet', mechanic: 'breach', min_pack_size: 9 }, 'only for a waystone']
  ])('%j is told how to ask, and spends no search', async (args, said) => {
    const { ok, text } = await open()(args)
    expect(ok).toBe(false)
    expect(text).toContain(said)
    expect(site.asked).toEqual([])
  })

  it('tells the fields when no waystone has the line', async () => {
    sell(waystone(1, 1, 30))
    const { text } = await open()({ ...T15, lines: ['#% increased Magic Pack Size'] })
    expect(text).toContain('Nothing like that is for sale')
    expect(text).toContain('"min_pack_size"')
  })

  it('counts in what is as good, asked for or not', async () => {
    for (const args of [{ min_pack_size: 5 }, {}]) {
      sell(waystone(1, 1, 10), waystone(2, 2, 30), waystone(3, 4, 30))
      const run = open()
      const { text } = await run({ ...T15, ...args, max_price: 4, currency: 'divine' })
      clock += 60_000
      const reference = /(item-\d+): .*\n {2}price 4 /.exec(text)![1]
      const made = await run({ reference }, 'link_to_item')
      expect(offerIn(made.text)?.amount).toBe(2)
      clock += 600_000
    }
  })

  it('once the site refuses it, is left out and never insisted on', async () => {
    sell(waystone(1, 1, 30))
    const { search } = site.replies
    site.replies.search = { status: 400, body: {} }
    const run = open()
    const first = await run({ piece: 'waystone', min_pack_size: 20 })
    expect(first.text).toContain('probably for the numbers a waystone shows above its lines.')
    site.replies.search = search
    clock += 60_000
    const second = await run({ piece: 'waystone', min_pack_size: 20, max_price: 9 })
    expect(second.text).toContain('did not take the numbers a waystone shows above its lines')
    expect(searches()[1]!.filters).toMatchObject({
      type_filters: { filters: { category: { option: 'map.waystone' } } }
    })
    expect(searches()[1]!.filters).not.toHaveProperty('map_filters')
  })
})
