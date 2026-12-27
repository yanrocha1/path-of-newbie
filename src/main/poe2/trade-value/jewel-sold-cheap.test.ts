import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { isPortugueseItem, saleAdvice, salePrices } from '../../../shared/poe2/copied-item'
import {
  readTradeStats,
  type Checkable,
  type CopiedWorth,
  type TradeStatFilter
} from '../../../shared/poe2/trade'
import { itemInEnglish } from '../item-language'
import {
  openPretendSite,
  read,
  type PretendAsk,
  type Reply
} from './pretend-trade-site.test-support'
import { NO_LIMITS } from './trade-limits'
import { createTradeSite } from './trade-site'
import { createTradeValueDesk } from './trade-value-desk'

/** A real jewel, bought for 20 exalted while the card said 7 to 9: the prices and the rates are of that
 *  day, and nothing of who was selling is here. */
const STATS = readTradeStats(
  readFileSync(
    resolve(
      import.meta.dirname,
      '../../../../resources/pob-engine/pob/src/Data/TradeSiteStats.lua'
    ),
    'utf8'
  )
)
const RATES: Record<string, number> = { exalted: 1, chaos: 14, divine: 357 }
const LINES = [
  'Herald Skills deal #% increased Damage',
  '#% increased Attack Speed',
  '#% increased Elemental Ailment Threshold'
]
const jewel = (...mods: string[]): string =>
  [
    'Item Class: Jewels\nRarity: Rare\nPretend Eye\nEmerald',
    'Item Level: 80',
    LINES.map((line, at) => line.replace('#', mods[at]!)).join('\n')
  ].join('\n--------\n')
const DETAILED = jewel('24(16-24)', '4(2-4)', '14(12-18)')
const PLAIN = jewel('24', '4', '14')
const PORTUGUESE = [
  'Classe do Item: Joias\nRaridade: Raro\nOlho Inventado\nEsmeralda',
  'Nível do Item: 80',
  [
    'Habilidades de arauto causam dano aumentado em 24(16-24)%',
    'Velocidade de ataque aumentada em 4(2-4)%',
    'Resistência-limite a afecções elementais aumentada em 14(12-18)%'
  ].join('\n')
].join('\n--------\n')

type ForSale = readonly [
  amount: number,
  currency: string,
  mods: readonly [herald: number, speed: number, threshold: number]
]
const WORSE: readonly ForSale[] = [7, 8, 8, 9, 9, 9, 9, 9, 9, 9].map((amount) => [
  amount,
  'exalted',
  [20, 3, 12]
])
const AS_GOOD: readonly ForSale[] = [
  [10, 'exalted', [24, 4, 14]],
  [1, 'chaos', [24, 4, 15]],
  [3, 'chaos', [24, 4, 14]],
  [1, 'divine', [24, 4, 16]],
  [1, 'divine', [24, 4, 17]],
  [10, 'divine', [24, 4, 18]]
]
/** So many that nobody reads. */
const REST = 96

let site: Awaited<ReturnType<typeof openPretendSite>>
/** The site finds only what has at least what the search asks for, the cheapest first. */
function sells(forSale: readonly ForSale[], rest = 0): void {
  let shown: readonly ForSale[] = []
  const search = ({ body }: PretendAsk): Reply => {
    const { stats } = (body as { query: { stats: { filters: TradeStatFilter[] }[] } }).query
    const least = LINES.map((line) => {
      const ids = STATS.get(line.toLowerCase())!
      const asked = stats.flatMap(({ filters }) => filters).find(({ id }) => ids.includes(id))
      return asked?.value?.min ?? 0
    })
    const found = forSale.filter(([, , mods]) => mods.every((mod, at) => mod >= least[at]!))
    shown = found.slice(0, 10)
    return {
      body: {
        id: 'PretendSearch',
        total: found.length + (found.length > shown.length ? rest : 0),
        result: shown.map((_, at) => String(at).padStart(64, 'a'))
      }
    }
  }
  site.replies.search = search
  site.replies.fetch = () =>
    read(
      ...shown.map(([amount, currency, mods], at) => ({
        id: String(at),
        listing: { price: { amount, currency }, fee: 900, account: { name: `Pretend#${at}` } },
        item: {
          rarity: 'Rare',
          baseType: 'Emerald',
          explicitMods: LINES.map((line, mod) => ({
            description: line
              .replace('Attack Speed', '[Attack] Speed')
              .replace('#', `${mods[mod]}`),
            hash: `stat.${STATS.get(line.toLowerCase())![0]}`
          }))
        }
      }))
    )
}
const open = () =>
  createTradeValueDesk({
    site: createTradeSite(site.address),
    league: 'Pretend League',
    stats: async () => STATS,
    uniques: async () => new Map(),
    inExalted: (currency) => RATES[currency] ?? null,
    hasOldRates: () => false,
    remember: async () => NO_LIMITS,
    save: async () => undefined,
    wait: async () => undefined
  })
const signal = new AbortController().signal
async function worthOf(desk: ReturnType<typeof open>, text: string): Promise<Checkable> {
  const told: CopiedWorth[] = []
  await desk.of(text, signal, (worth) => told.push(worth))
  return told.at(-1) as Checkable
}

beforeEach(async () => {
  site = await openPretendSite()
})
afterEach(() => site.close())

it('begins where the ones as good begin, when the item says how good its lines are', async () => {
  sells([...WORSE, ...AS_GOOD], REST)
  const worth = await worthOf(open(), DETAILED)
  expect(site.asked).toHaveLength(2)
  expect(worth).toMatchObject({ is: 'range', low: 10, currency: 'exalted', total: 6 })
  expect(worth).not.toHaveProperty('atLeast')
})

it('says from how much up when only worse ones came, and a press finds the ones as good', async () => {
  sells([...WORSE, ...AS_GOOD], REST)
  const desk = open()
  const worth = await worthOf(desk, PLAIN)
  expect(worth).toMatchObject({ is: 'range', atLeast: true, low: 9, high: 9, total: 112 })
  expect(salePrices(worth as never)).toBeNull()
  expect(site.asked).toHaveLength(2)
  const closer = await desk.closer(PLAIN, worth, signal)
  expect(site.asked).toHaveLength(4)
  expect(closer).toMatchObject({ is: 'range', low: 10, total: 6, checked: { how: 'tighter' } })
  expect(closer).not.toHaveProperty('atLeast')
})

it('never takes one alone that asks far more for the price', async () => {
  sells([...WORSE.slice(0, 9), AS_GOOD.at(-1)!])
  expect(await worthOf(open(), PLAIN)).toMatchObject({ atLeast: true, low: 9 })
})

it.each([
  ['nearly at its best', jewel('23(16-24)', '4(2-4)', '14(12-18)')],
  ['copied from the game in Portuguese', PORTUGUESE]
])('begins with the ones as good for one %s, with one search and one reading', async (_, text) => {
  sells([...WORSE, ...AS_GOOD], REST)
  const english = isPortugueseItem(text) ? (await itemInEnglish(text)).text : text
  expect(await worthOf(open(), english)).toMatchObject({ is: 'range', low: 10, total: 6 })
  expect(site.asked).toHaveLength(2)
})

it('gives no price to list it for when the only one as good asks a fortune', async () => {
  sells([AS_GOOD.at(-1)!])
  const worth = await worthOf(open(), DETAILED)
  expect(worth).toMatchObject({ low: 10, currency: 'divine', trust: 'low', why: 'few-sellers' })
  expect(saleAdvice(worth as never)).toEqual({ is: 'high' })
})
