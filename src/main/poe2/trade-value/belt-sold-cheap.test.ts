import { afterEach, beforeEach, expect, it } from 'vitest'
import { saleAdvice, saleOf } from '../../../shared/poe2/copied-item'
import {
  readTradeStats,
  readUniqueRolls,
  searchOfItem,
  type CopiedWorth,
  type TradeQuery
} from '../../../shared/poe2/trade'
import {
  ad,
  found,
  openPretendSite,
  read,
  type PretendAsk
} from './pretend-trade-site.test-support'
import { NO_LIMITS } from './trade-limits'
import { createTradeSite } from './trade-site'
import { createTradeValueDesk } from './trade-value-desk'

/** A real belt, worth about 22 exalted while the card said 1 and to leave it: the prices are of that
 *  day. Every one of the cheapest was of who had to be met. */
const BELT = 'Item Class: Belts\nRarity: Normal\nHeavy Belt\n--------\nItem Level: 79'
const BAIT = Array.from({ length: 10 }, () => 1)
const AT_ONCE = [4, 22, 23, 23, 24, 25, 25, 25, 25, 25]
const NOW = Date.parse('2030-01-01T12:00:00Z')
const DAY = 86_400_000
const RATES: Record<string, number> = { exalted: 1, chaos: 14.7, divine: 357, transmute: 0.01 }

const STATS = readTradeStats(
  '{ ["id"] = "explicit.stat_1", ["text"] = "# to maximum Life" }, { ["id"] = "explicit.stat_2", ["text"] = "# to maximum Mana" }'
)
const UNIQUES = readUniqueRolls(['[[\nPretend Bond\nHeavy Belt\n+(40-60) to maximum Life\n]]'])
const known = { stats: async () => STATS, uniques: async () => UNIQUES }

let site: Awaited<ReturnType<typeof openPretendSite>>
let now: number
beforeEach(async () => {
  site = await openPretendSite()
  now = NOW
})
afterEach(() => site.close())

const queryOf = ({ body }: PretendAsk): TradeQuery => (body as { query: TradeQuery }).query
const searches = (): TradeQuery[] =>
  site.asked.filter(({ method }) => method === 'POST').map(queryOf)

/** The site answers each search with those it is for. */
function sells(atOnce: readonly number[], total = atOnce.length, currency = 'exalted'): void {
  let isAtOnce = true
  site.replies.search = (asked) => {
    isAtOnce = queryOf(asked).status.option === 'securable'
    return isAtOnce ? found(atOnce.length, total) : found(10, 10_000)
  }
  site.replies.fetch = () =>
    read(...(isAtOnce ? atOnce : BAIT).map((amount) => ad(amount, currency, isAtOnce)))
}
const open = () =>
  createTradeValueDesk({
    ...known,
    site: createTradeSite(site.address),
    league: 'Pretend League',
    inExalted: (currency) => RATES[currency] ?? null,
    hasOldRates: () => false,
    remember: async () => NO_LIMITS,
    save: async () => undefined,
    now: () => now,
    wait: async () => undefined
  })
type Range = Extract<CopiedWorth, { is: 'range' }>
async function worthOf(text: string, desk = open()): Promise<CopiedWorth> {
  const told: CopiedWorth[] = []
  await desk.of(text, new AbortController().signal, (worth) => told.push(worth))
  return told.at(-1)!
}

it('is worth what is asked by who sells at once, and is told to be sold', async () => {
  sells(AT_ONCE, 9714)
  const worth = (await worthOf(BELT)) as Range
  expect(worth).toMatchObject({ is: 'range', low: 22, high: 24, total: 9714, trust: 'high' })
  expect(worth).not.toHaveProperty('glut')
  expect(saleOf({ worth })).toBe('sell')
  expect(saleAdvice(worth)).toMatchObject({ is: 'price', prices: { quick: 22 } })
  expect(searches()).toHaveLength(1)
  // What the person opens is the very search the price came from.
  expect(worth.search).toEqual(searches()[0])
  expect(worth.search.status).toEqual({ option: 'securable' })
})

it('is the same for the AI', async () => {
  sells(AT_ONCE, 9714)
  const real = createTradeSite(site.address)
  const worth = await open().askedByAi(BELT, false, {
    search: async (query) => (await real.search(query, 'Pretend League')) as never,
    read: async (one) => (await real.read(one)) as never
  })
  expect(worth).toMatchObject({ is: 'range', low: 22, search: { status: { option: 'securable' } } })
})

it('begins at the 22 and not at the lone 4 below it, also when all of them are days old', async () => {
  sells(AT_ONCE, 9714)
  now = NOW + 5 * DAY
  expect(await worthOf(BELT)).toMatchObject({ low: 22, trust: 'low', why: 'old-ads' })
  sells([4, 22, 23, 24], 40)
  expect(await worthOf(BELT)).toMatchObject({ low: 22 })
})

it('with few who sell at once shows them with low trust, and searches no more', async () => {
  sells([0.5, 0.6])
  const worth = (await worthOf(BELT)) as Range
  expect(worth).toMatchObject({ is: 'range', low: 0.5, trust: 'low', why: 'few-sellers' })
  expect(worth).not.toHaveProperty('sale')
  expect(saleOf({ worth })).toBe('may-sell')
  expect(searches()).toHaveLength(1)
})

it('with nobody who sells at once has no price, and searches no more', async () => {
  sells([])
  const worth = await worthOf(BELT)
  expect(worth).toMatchObject({ is: 'none', search: { status: { option: 'securable' } } })
  expect(saleOf({ worth })).toBe('unknown')
  expect(searches()).toHaveLength(1)
})

it('never takes who has to be met, even if the site sends one', async () => {
  site.replies.search = found(6, 200)
  site.replies.fetch = read(
    ad(1, 'exalted', false),
    ad(1, 'exalted', false),
    ...[22, 23, 23, 24].map((amount) => ad(amount, 'exalted'))
  )
  expect(await worthOf(BELT)).toMatchObject({ low: 22, sellers: 4 })
})

it('is not worthless because the cheapest are in a coin that costs nothing', async () => {
  sells(BAIT, 9714, 'transmute')
  const worth = (await worthOf(BELT)) as Range
  expect(worth).toMatchObject({ trust: 'low', why: 'odd-coin' })
  expect(worth).not.toHaveProperty('glut')
  expect(saleOf({ worth })).toBe('may-sell')
})

const LINES = '--------\nItem Level: 79\n--------\n+50 to maximum Life\n+40 to maximum Mana'
it.each([
  ['a plain base', BELT],
  ['a magic piece', `Item Class: Belts\nRarity: Magic\nHeavy Belt\n${LINES}`],
  ['a rare', `Item Class: Belts\nRarity: Rare\nDoom Loop\nHeavy Belt\n${LINES}`],
  ['a unique', `Item Class: Belts\nRarity: Unique\nPretend Bond\nHeavy Belt\n${LINES}`],
  ['a jewel', `Item Class: Jewels\nRarity: Rare\nDoom Eye\nEmerald\n${LINES}`],
  ['a gem', 'Item Class: Skill Gems\nRarity: Gem\nPretend Bolt\n--------\nLevel: 19'],
  [
    'a waystone',
    'Item Class: Waystones\nRarity: Normal\nWaystone (Tier 15)\n--------\nItem Level: 79'
  ],
  ['a tablet', 'Item Class: Tablet\nRarity: Normal\nBreach Tablet\n--------\nItem Level: 79']
])('looks only for who sells at once, of %s', async (_what, text) => {
  const search = await searchOfItem(text, known)
  const { looser, tighter } = search!.closer ?? {}
  for (const query of [search!.query, looser, tighter]) {
    expect(query?.status ?? { option: 'securable' }).toEqual({ option: 'securable' })
  }
})
