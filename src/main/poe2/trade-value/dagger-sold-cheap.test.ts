import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { saleAdvice } from '../../../shared/poe2/copied-item'
import {
  readBaseFacts,
  readLine,
  readTradeStats,
  type CopiedWorth,
  type TradeQuery
} from '../../../shared/poe2/trade'
import real from '../../../shared/poe2/trade/real-prices/dagger-engulf.json'
import { openPretendSite, read, type PretendAsk } from './pretend-trade-site.test-support'
import { NO_LIMITS } from './trade-limits'
import { createTradeSite } from './trade-site'
import { createTradeValueDesk } from './trade-value-desk'

/** A real dagger, bought for 6 divine while the card said 1 chaos: the ads and the rates are of that day,
 *  and nothing of who was selling is here. */
const DATA = resolve(import.meta.dirname, '../../../../resources/pob-engine/pob/src/Data')
const STATS = readTradeStats(readFileSync(resolve(DATA, 'TradeSiteStats.lua'), 'utf8'))
const BASES = readBaseFacts(
  readdirSync(resolve(DATA, 'Bases')).map((name) =>
    readFileSync(resolve(DATA, 'Bases', name), 'utf8')
  )
)
const RATES: Record<string, number> = { exalted: 1, ...real.inExalted }
const ENGULF = 'Trigger Engulf In Darkness on Hit with Chaos Skills'

type Ad = {
  readonly amount: number
  readonly currency: string
  readonly dps: number
  readonly pdps: number
  readonly mods: readonly string[]
}
const priceOf = ({ amount, currency }: Ad): number => amount * RATES[currency]!
/** Without the many ones that came for the level of the skills alone. */
const REAL: readonly Ad[] = real.searches
  .slice(1)
  .flatMap(({ ads }) => ads as readonly Ad[])
  .filter(
    (one, at, all) => all.findIndex((other) => JSON.stringify(other) === JSON.stringify(one)) === at
  )
/** Without the line that makes the price, for next to nothing. */
const WITHOUT_ENGULF: readonly Ad[] = Array.from({ length: 30 }, (_, at) => ({
  amount: 1 + Math.floor(at / 10),
  currency: 'chaos',
  dps: 390 + at,
  pdps: 90,
  mods: [
    '+2 to Level of all Attack Skills',
    '24% increased Attack Speed',
    'Adds 50 to 80 Cold Damage'
  ]
}))

const idsOf = (line: string): readonly string[] => {
  const { shape } = readLine(line)
  return STATS.get(`${shape} (local)`) ?? STATS.get(shape) ?? []
}
const mean = (line: string): number => {
  const { numbers } = readLine(line)
  return numbers.reduce((sum, one) => sum + one, 0) / (numbers.length || 1)
}
function isFound({ dps, pdps, mods }: Ad, { stats, filters }: TradeQuery): boolean {
  const shown: Record<string, number> = { dps, pdps }
  return (
    Object.entries(filters.equipment_filters?.filters ?? {}).every(
      ([name, asked]) => shown[name]! >= (asked as unknown as { min: number }).min
    ) &&
    stats.every((group) => {
      const met = group.filters.filter(({ id, value }) =>
        mods.some(
          (line) =>
            idsOf(line).includes(id) &&
            mean(line) >= ((value as { min?: number } | undefined)?.min ?? -Infinity)
        )
      )
      return met.length >= (group.type === 'count' ? group.value!.min! : group.filters.length)
    })
  )
}

let site: Awaited<ReturnType<typeof openPretendSite>>
const asked: TradeQuery[] = []
/** It finds what is asked for, the cheapest first, with as many more that nobody reads. */
function sells(ads: readonly Ad[], more: number): void {
  let shown: readonly Ad[] = []
  site.replies.search = ({ body }: PretendAsk) => {
    const { query } = body as { query: TradeQuery }
    asked.push(query)
    const found = ads
      .filter((one) => isFound(one, query))
      .toSorted((a, b) => priceOf(a) - priceOf(b))
    shown = found.slice(0, 10)
    return {
      body: {
        id: 'PretendSearch',
        total: found.length + (found.length > 10 ? more : 0),
        result: shown.map((_, at) => String(at).padStart(64, 'a'))
      }
    }
  }
  site.replies.fetch = () =>
    read(
      ...shown.map(({ amount, currency, dps, pdps, mods }, at) => ({
        id: String(at),
        listing: { price: { amount, currency }, fee: 900, account: { name: `Pretend#${at}` } },
        item: {
          rarity: 'Rare',
          baseType: 'Storm Dagger',
          extended: { dps, pdps },
          explicitMods: mods.map((line) => ({ description: line, hash: `stat.${idsOf(line)[0]}` }))
        }
      }))
    )
}
async function worthOf(text: string): Promise<CopiedWorth> {
  const told: CopiedWorth[] = []
  const desk = createTradeValueDesk({
    site: createTradeSite(site.address),
    league: 'Pretend League',
    stats: async () => STATS,
    uniques: async () => new Map(),
    bases: async () => BASES,
    inExalted: (currency) => RATES[currency] ?? null,
    hasOldRates: () => false,
    remember: async () => NO_LIMITS,
    save: async () => undefined,
    wait: async () => undefined
  })
  await desk.of(text, new AbortController().signal, (worth) => told.push(worth))
  return told.at(-1)!
}
const asksFor = (query: TradeQuery, line: string): boolean =>
  query.stats.some(({ filters }) => filters.every(({ id }) => idsOf(line).includes(id)))

beforeEach(async () => {
  asked.length = 0
  site = await openPretendSite()
})
afterEach(() => site.close())

it.each([
  ['as they were', REAL],
  ['with many worse for next to nothing', [...REAL, ...WITHOUT_ENGULF]]
])(
  'is worth some divines, and more than that when nothing can tell how much: %s',
  async (_, ads) => {
    sells(ads, 799)
    const worth = await worthOf(real.item)
    expect(worth).toMatchObject({
      is: 'range',
      currency: 'divine',
      low: 5,
      atLeast: true,
      trust: 'low',
      why: 'set-apart',
      alike: { in: 6, of: 6 }
    })
    expect(worth).toMatchObject({
      lacks: [{ is: 'fractured' }, { is: 'skill', text: 'Grasp of Darkness' }]
    })
    expect(saleAdvice(worth as never)).not.toMatchObject({ is: 'price' })
    expect(asked.length).toBeLessThanOrEqual(2)
    for (const line of [ENGULF, '+2 to Level of all Attack Skills', '25% increased Attack Speed']) {
      expect(asksFor(asked[0]!, line)).toBe(true)
    }
  }
)

it('says nothing of a price for sure by those without the line that makes it', async () => {
  sells(WITHOUT_ENGULF, 9000)
  const worth = await worthOf(real.item)
  expect(asked).toHaveLength(2)
  // The weakest goes first, and the one that makes the price never.
  expect(asked.every((query) => asksFor(query, ENGULF))).toBe(true)
  expect(worth.is).toBe('none')
})
