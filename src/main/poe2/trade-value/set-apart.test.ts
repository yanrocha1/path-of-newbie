import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readTradeStats, USES_LEFT, type CopiedWorth } from '../../../shared/poe2/trade'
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
it('never lets a few with the fractured line raise the price, and never closes it', async () => {
  const few = many(4, [50, 'divine'], { lines: [LIFE, chaosDamage('fractured')] })
  const worth = await worthOf(FRACTURED, [...PLAIN, ...few])
  expect(worth).toMatchObject({
    is: 'range',
    low: 2,
    currency: 'chaos',
    atLeast: true,
    trust: 'low',
    lacks: [{ is: 'fractured' }]
  })
  expect(worth).not.toHaveProperty('sale')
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

const CHEST = { category: 'armour.chest', base: 'Vile Robe', numbers: { es: 300 } }
const ENERGY = { stat: 'explicit.stat_4052037485', text: '+90 to maximum Energy Shield' }
const THREE_PLACES = [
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

it('asks for the places for runes when there are more than usual', async () => {
  const chest = CHEST
  const [energy, text] = [ENERGY, THREE_PLACES]
  const worth = await worthOf(text, [
    ...many(20, [1, 'chaos'], { ...chest, sockets: 2, lines: [energy] }),
    ...many(6, [3, 'divine'], { ...chest, sockets: 3, lines: [energy] })
  ])
  expect(worth).toMatchObject({ is: 'range', low: 3, currency: 'divine' })
})

/** The same twenty draws each time. */
const DRAWS = Array.from({ length: 20 }, (_, seed) => {
  let state = seed * 7919 + 1
  return (from: number, to: number): number => {
    state = (state * 48271) % 2147483647
    return Number((from + (to - from) * (state / 2147483647)).toFixed(2))
  }
})

it.each(DRAWS)(
  'is worth what five or more with its places for runes ask together',
  async (draw) => {
    const together = Math.round(draw(5, 9))
    const worth = await worthOf(THREE_PLACES, [
      ...many(20, [4, 'exalted'], { ...CHEST, sockets: 2, lines: [ENERGY] }),
      ...Array.from({ length: 10 }, (_, at) =>
        ad([at < together ? draw(3, 4) : draw(9, 30), 'divine'], {
          ...CHEST,
          sockets: 3,
          lines: [ENERGY]
        })
      )
    ])
    expect(worth).toMatchObject({ is: 'range', currency: 'divine' })
    expect(worth).toHaveProperty(
      'low',
      expect.toSatisfy((low: number) => low >= 3 && low <= 4)
    )
  }
)

const RESISTANCE = '+23% to Chaos Resistance'
const resistance = (kind: string) => ({ stat: `${kind}.stat_2923486259`, text: RESISTANCE })
const RESISTANT = [
  ...ring(`${RESISTANCE} (fractured)`, '+60 to maximum Life'),
  '--------',
  'Fractured Item'
]
const RESISTANT_PLAIN = many(20, [10, 'exalted'], { lines: [LIFE, resistance('explicit')] })

it.each(DRAWS)('says beside the value what a few with the fractured line ask', async (draw) => {
  const asks = [draw(0.86, 1), draw(0.86, 1), draw(0.86, 1)]
  const worth = await worthOf(RESISTANT, [
    ...RESISTANT_PLAIN,
    ...asks.map((amount) => ad([amount, 'divine'], { lines: [LIFE, resistance('fractured')] }))
  ])
  expect(worth).toMatchObject({
    is: 'range',
    low: 10,
    currency: 'exalted',
    atLeast: true,
    trust: 'low',
    lacks: [{ is: 'fractured' }]
  })
  const { closest } = worth as Extract<CopiedWorth, { is: 'range' }>
  // Under one divine it is said in the coin of the value.
  const inDivine = (amount: number): number =>
    (amount * RATES[closest!.currency ?? 'exalted']!) / RATES.divine!
  expect(inDivine(closest!.low)).toBeCloseTo(Math.min(...asks))
  expect(inDivine(closest!.high)).toBeCloseTo(Math.max(...asks))
})

type Ask = readonly [number, string]
const divines = (...amounts: readonly number[]): readonly Ask[] =>
  amounts.map((amount) => [amount, 'divine'])
const DEAR = divines(20, 21, 22, 23, 24)
const DEARER = divines(40, 42, 44, 46, 48)
const [CHAOS, EXALTED] = ['chaos', 'exalted']
const MIXED: readonly Ask[] = [
  [20, 'divine'],
  [420, CHAOS],
  [22, 'divine'],
  [9200, EXALTED],
  [24, 'divine']
]
/** From the common piece, whatever has what sets it apart would be sold for next to nothing. */
const SET_APART = {
  'a chest with places for runes more': (asks: readonly Ask[]) =>
    worthOf(THREE_PLACES, [
      ...many(20, [4, 'exalted'], { ...CHEST, sockets: 2, lines: [ENERGY] }),
      ...asks.map((ask) => ad(ask, { ...CHEST, sockets: 3, lines: [ENERGY] }))
    ]),
  'a ring with a fractured line': (asks: readonly Ask[]) =>
    worthOf(RESISTANT, [
      ...RESISTANT_PLAIN,
      ...asks.map((ask) => ad(ask, { lines: [LIFE, resistance('fractured')] }))
    ])
}

describe.each(Object.entries(SET_APART))('of %s', (_what, ask) => {
  /** With this many for sale how few they are is no reason, and only the prices are. */
  const beside = (asks: readonly Ask[], above: readonly number[]) =>
    ask([...asks, ...divines(...above)])
  it.each([
    ['three alike', divines(1, 1, 1), DEAR, 20],
    ['three alike of next to nothing', divines(0.1, 0.1, 0.1), DEAR, 20],
    [
      'three in chaos',
      [
        [1, CHAOS],
        [1, CHAOS],
        [1, CHAOS]
      ],
      DEAR,
      20
    ],
    [
      'three in many coins',
      [
        [1, 'divine'],
        [20, CHAOS],
        [400, EXALTED]
      ],
      MIXED,
      20
    ],
    ['three apart', divines(1, 1.6, 2.6), DEARER, 40],
    [
      'three far apart in many coins',
      [
        [3, CHAOS],
        [300, EXALTED],
        [2, 'divine']
      ],
      MIXED,
      20
    ],
    ['two that are nearer', divines(5, 9), DEAR, 20]
  ] as const)('bait of %s never hides what five ask', async (_bait, bait, dear, low) => {
    for (const above of [[], [60, 90], [60, 90, 100, 110, 120, 130, 140]]) {
      const worth = await beside([...bait, ...dear], above)
      expect(worth, above.join()).toMatchObject({ is: 'range', currency: 'divine' })
      expect((worth as Extract<CopiedWorth, { is: 'range' }>).low, above.join()).toBeCloseTo(low)
    }
  })

  it.each([
    ['apart', divines(10, 16, 26), DEARER, 10],
    ['alike at a fifth', divines(4, 4, 4), DEAR, 4],
    ['alike at a half', divines(10, 10, 10), DEAR, 10],
    [
      'in many coins',
      [
        [200, CHAOS],
        [6400, EXALTED],
        [26, 'divine']
      ],
      DEARER,
      10
    ]
  ] as const)(
    'begins at the first of three cheaper ones %s, never at the common piece',
    async (_how, cheap, dear, low) => {
      for (const above of [
        [60, 90],
        [60, 90, 100, 110, 120, 130, 140]
      ]) {
        const worth = await beside([...cheap, ...dear], above)
        expect(worth, above.join()).toMatchObject({
          is: 'range',
          currency: 'divine',
          atLeast: true
        })
        expect((worth as Extract<CopiedWorth, { is: 'range' }>).low, above.join()).toBeCloseTo(low)
      }
    }
  )
})

it.each([
  ['the same as the value', [10, 10, 10], undefined],
  ['nothing together', [30, 90], undefined],
  ['bait and a dream around two that agree', [2, 300, 340, 4000], { low: 300, high: 340 }]
])('beside the value leaves out %s', async (_what, asks, closest) => {
  const worth = await worthOf(RESISTANT, [
    ...RESISTANT_PLAIN,
    ...asks.map((amount) => ad([amount, 'exalted'], { lines: [LIFE, resistance('fractured')] }))
  ])
  expect(worth).toMatchObject({ is: 'range', low: 10, atLeast: true })
  expect((worth as Extract<CopiedWorth, { is: 'range' }>).closest).toEqual(closest)
})

it('says nothing more when none with the fractured line is for sale', async () => {
  expect(await worthOf(RESISTANT, RESISTANT_PLAIN)).not.toHaveProperty('closest')
})

/** A ring worth 5 divine was told as "0.40 to 4". */
it.each([
  ['bait and one far above', [0.4, 4], { is: 'unsure', lacks: [] }],
  ['two that do not agree', [0.45, 9], { is: 'unsure', lacks: [] }],
  ['bait below two that agree', [0.4, 4, 4.5], { is: 'range', low: 4 }],
  ['nobody that agrees', [0.4, 1.5, 4, 12], { is: 'unsure', lacks: [] }]
])('never tells a range from %s', async (_what, prices, said) => {
  const ads = prices.map((amount) => ad([amount, 'divine'], {}))
  const worth = await worthOf(ring('+60 to maximum Life'), ads)
  expect(worth).toMatchObject(said)
  expect(worth).not.toHaveProperty('ofWorse')
})

const tabletLine = {
  breach: {
    stat: 'explicit.stat_3762913035',
    text: 'Unstable Breaches in Map spawn an additional Rare Monster when Stabilised'
  },
  quantity: (value: number) => ({
    stat: 'explicit.stat_2390685262',
    text: `${value}% increased Quantity of Items found in Map`
  }),
  pack: (value: number) => ({
    stat: 'explicit.stat_2017682521',
    text: `${value}% increased Pack Size in Map`
  })
}
it('of a tablet never lets go of the two lines that pay together for one that is on cheap ones', async () => {
  const { breach, quantity, pack } = tabletLine
  const tablet = {
    category: 'map.tablet',
    base: 'Breach Tablet',
    level: 0,
    lines: [{ stat: USES_LEFT, text: '10 uses remaining' }]
  }
  const withLines = (...lines: PretendAd['piece']['lines']) => ({
    ...tablet,
    lines: [...tablet.lines, ...lines]
  })
  const text = [
    'Item Class: Tablet',
    'Rarity: Rare',
    'Pretend Chart',
    'Breach Tablet',
    '--------',
    'Item Level: 80',
    '--------',
    'Adds Breaches to a Map (implicit)',
    '10 uses remaining (implicit)',
    '--------',
    breach.text,
    quantity(12).text,
    pack(9).text
  ]
  const worth = await worthOf(text, [
    ...many(20, [1, 'chaos'], withLines(breach)),
    ...many(20, [2, 'exalted'], withLines(quantity(11))),
    ...many(6, [2, 'divine'], withLines(quantity(12), pack(9)))
  ])
  expect(worth).toMatchObject({ is: 'range', low: 2, currency: 'divine', atLeast: true })
})

it('of a corruption says the same whether the line or only its title says where it is from', async () => {
  const own = '6(4-6)% increased Skill Speed'
  const [title, ending] = await Promise.all(
    [
      ['{ Corruption Enhancement }', own],
      ['{ Corruption Enhancement }', `${own} (enchant)`]
    ].map((lines) =>
      worthOf(
        [...ring(...lines, '--------', '+60 to maximum Life'), '--------', 'Corrupted'],
        many(20, [2, 'chaos'], { corrupted: true, lines: [LIFE] })
      )
    )
  )
  expect(title).toMatchObject({ is: 'range', atLeast: true })
  expect({ ...title, at: 0 }).toEqual({ ...ending, at: 0 })
})
