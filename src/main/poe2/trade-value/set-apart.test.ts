import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { readTradeStats, type CopiedWorth } from '../../../shared/poe2/trade'
import { openMarket } from './price-proof/pretend-market.test-support'
import type { PretendAd } from './price-proof/pretend-piece.test-support'
import { NO_LIMITS } from './trade-limits'
import { createTradeSite } from './trade-site'
import { createTradeValueDesk } from './trade-value-desk'

const DATA = resolve(import.meta.dirname, '../../../../resources/pob-engine/pob/src/Data')
const STATS = readTradeStats(readFileSync(resolve(DATA, 'TradeSiteStats.lua'), 'utf8'))
const NOW = Date.parse('2030-01-01T12:00:00Z')
const RATES: Readonly<Record<string, number>> = { exalted: 1, chaos: 20, divine: 400 }

const LIFE = { stat: 'explicit.stat_3299347043', text: '+60 to maximum Life' }
const chaosDamage = (kind: string) => ({
  stat: `${kind}.stat_736967255`,
  text: '38% increased Chaos Damage'
})
let sellers = 0
const ad = (
  [amount, currency]: readonly [number, string],
  piece: Partial<PretendAd['piece']>
): PretendAd => ({
  amount,
  currency,
  instant: true,
  seller: `Pretend#${(sellers += 1)}`,
  listedAt: NOW - 3_600_000,
  standsFor: 1,
  piece: {
    category: 'accessory.ring',
    base: 'Amethyst Ring',
    rarity: 'Rare',
    itemLevel: 82,
    level: 50,
    sockets: 0,
    quality: 0,
    corrupted: false,
    numbers: {},
    lines: [LIFE],
    ...piece
  }
})
const many = (count: number, ...of: Parameters<typeof ad>): PretendAd[] =>
  Array.from({ length: count }, () => ad(...of))

async function worthOf(text: readonly string[], ads: readonly PretendAd[]) {
  let clock = NOW
  const market = openMarket(ads, () => clock)
  const desk = createTradeValueDesk({
    stats: async () => STATS,
    uniques: async () => new Map(),
    site: createTradeSite('http://pretend.test', market.fetchFn),
    league: 'Pretend League',
    inExalted: (coin) => RATES[coin] ?? null,
    hasOldRates: () => false,
    remember: async () => NO_LIMITS,
    save: async () => {},
    now: () => clock,
    wait: async (ms) => {
      clock += ms
    }
  })
  const told: CopiedWorth[] = []
  await desk.of(text.join('\n'), new AbortController().signal, (worth) => told.push(worth))
  expect(market.notKnown).toEqual([])
  expect(market.queries.length).toBeLessThanOrEqual(2)
  return told.at(-1)
}

const ring = (...lines: readonly string[]): readonly string[] => [
  'Item Class: Rings',
  'Rarity: Rare',
  'Pretend Loop',
  'Amethyst Ring',
  '--------',
  'Item Level: 82',
  '--------',
  ...lines
]
const FRACTURED = [
  ...ring('38% increased Chaos Damage (fractured)', '+60 to maximum Life'),
  '--------',
  'Fractured Item'
]
const PLAIN = many(20, [2, 'chaos'], { lines: [LIFE, chaosDamage('explicit')] })

it('of a fractured line finds what those with it fractured ask', async () => {
  const those = many(6, [4, 'divine'], { lines: [LIFE, chaosDamage('fractured')] })
  const worth = await worthOf(FRACTURED, [...PLAIN, ...those])
  expect(worth).toMatchObject({ is: 'range', low: 4, currency: 'divine' })
  expect(worth).not.toHaveProperty('lacks')
})
it('says it does not know when none for sale has the fractured line', async () => {
  expect(await worthOf(FRACTURED, PLAIN)).toMatchObject({
    is: 'unsure',
    lacks: [{ is: 'fractured' }]
  })
})

it('says it does not know when none has the line the site has no name for', async () => {
  const line = 'Trigger Bone Shrapnel when Pinning an enemy'
  const worth = await worthOf(ring('+60 to maximum Life', line), many(20, [2, 'chaos'], {}))
  expect(worth).toMatchObject({ is: 'unsure', lacks: [{ is: 'line', text: line }] })
})

it('asks for the places for runes when there are more than usual', async () => {
  const chest = { category: 'armour.chest', base: 'Vile Robe', numbers: { es: 300 } }
  const energy = { stat: 'explicit.stat_4052037485', text: '+90 to maximum Energy Shield' }
  const text = [
    'Item Class: Body Armours',
    'Rarity: Rare',
    'Pretend Shell',
    'Vile Robe',
    '--------',
    'Quality: +20% (augmented)',
    'Energy Shield: 300 (augmented)',
    '--------',
    'Sockets: S S S',
    '--------',
    'Item Level: 82',
    '--------',
    '+90 to maximum Energy Shield'
  ]
  const worth = await worthOf(text, [
    ...many(20, [1, 'chaos'], { ...chest, sockets: 2, lines: [energy] }),
    ...many(6, [3, 'divine'], { ...chest, sockets: 3, lines: [energy] })
  ])
  expect(worth).toMatchObject({ is: 'range', low: 3, currency: 'divine' })
})

/** A ring worth 5 divine was told as "0.40 to 4". */
it.each([
  ['bait and one far above', [0.4, 4], { is: 'unsure', lacks: [] }],
  ['two that do not agree', [0.45, 9], { is: 'unsure', lacks: [] }],
  ['bait below two that agree', [0.4, 4, 4.5], { is: 'range', low: 4 }],
  ['nobody that agrees', [0.4, 1.5, 4, 12], { is: 'unsure', lacks: [] }]
])('never tells a range from %s', async (_what, prices, said) => {
  const ads = prices.map((amount) => ad([amount, 'divine'], {}))
  expect(await worthOf(ring('+60 to maximum Life'), ads)).toMatchObject(said)
})
