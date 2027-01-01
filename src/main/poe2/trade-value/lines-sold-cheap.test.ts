import { expect, it } from 'vitest'
import {
  heldByRareLine,
  readTradeStats,
  secondSearch,
  valueSearch,
  type Answer,
  type CopiedWorth,
  type TradeQuery
} from '../../../shared/poe2/trade'
import { linesOfItem } from '../../../shared/poe2/trade/copied-lines'
import { NOW } from './price-proof/goods-market.test-support'
import type { PretendAd } from './price-proof/pretend-piece.test-support'
import { RATES } from './price-proof/pretend-piece.test-support'
import { STAT_LIST, STATS_FILE } from './price-proof/trade-stat-texts.test-support'
import { closerOne } from './search-keys'
import { shapeOf } from './wide-proof/game-data.test-support'
import { copied, type Beside } from './wide-proof/ask-app.test-support'

/** Every item and every ad here is invented. */
const idOf = (text: string): string => {
  const own = STAT_LIST.filter(([id]) => id.startsWith('explicit.'))
  const found = own.find(([, said]) => shapeOf(said) === shapeOf(text))
  if (!found) {
    throw new Error(`no name for ${text}`)
  }
  return found[0]
}
type Thing = { readonly category: string; readonly base: string; readonly itemClass: string }
const AMULET = { category: 'accessory.amulet', base: 'Stellar Amulet', itemClass: 'Amulets' }
const BELT = { category: 'accessory.belt', base: 'Heavy Belt', itemClass: 'Belts' }
const WAND = { category: 'weapon.wand', base: 'Withered Wand', itemClass: 'Wands' }
const FOCUS = { category: 'armour.focus', base: 'Druidic Focus', itemClass: 'Foci' }

let sellers = 0
const sells = (
  { category, base }: Thing,
  chaos: number,
  lines: readonly string[],
  {
    es = 0,
    instant = true,
    standsFor = 1,
    corrupted = false,
    seller = `Pretend#${(sellers += 1)}`
  } = {}
): PretendAd => ({
  piece: {
    category,
    base,
    rarity: 'Rare',
    itemLevel: 82,
    level: 60,
    sockets: 0,
    quality: 0,
    corrupted,
    lines: lines.map((text) => ({ stat: idOf(text), text })),
    numbers: es > 0 ? { es } : {}
  },
  amount: chaos,
  currency: 'chaos',
  instant,
  seller,
  listedAt: NOW - 3_600_000,
  standsFor
})
const textOf = ({ base, itemClass }: Thing, lines: readonly string[], es = 0): string =>
  `Item Class: ${itemClass}\nRarity: Rare\nDoom Loop\n${base}\n--------\n${es ? `Energy Shield: ${es}\n--------\n` : ''}Item Level: 82\n--------\n${lines.join('\n')}`

type Range = Extract<CopiedWorth, { is: 'range' }>
async function valueOf(text: string, ads: readonly PretendAd[], beside?: Beside) {
  const { worth, searches } = await copied(text, ads, beside)
  if (worth?.is !== 'range') {
    throw new Error(`no value: ${worth?.is}`)
  }
  const chaos = (amount: number): number => (amount * RATES[worth.currency]!) / RATES.chaos!
  return { worth, searches, low: chaos(worth.low), high: chaos(worth.high) }
}
const asked = ({ stats }: TradeQuery): readonly unknown[] =>
  stats.flatMap(({ filters }) =>
    [...filters].map(({ id, value }) => [id, value && 'min' in value ? value.min : undefined])
  )

const LEVEL = '+4 to Level of all Chaos Spell Skills'
const TRIO = [LEVEL, '72% increased Spell Damage', '14% increased Cast Speed']
const BESIDE = ['+88 to maximum Life', '+31% to Fire Resistance'] as const
/** The wider search asks for as much of it as the first one. */
const WHOLE = '+2 to Level of all Projectile Skills'
const JUNK = ['+12 to Strength', '+20 to maximum Mana']
/** Without the rare line, as many as anybody wants for next to nothing. */
const poor = (thing: Thing): readonly PretendAd[] =>
  Array.from({ length: 12 }, () => sells(thing, 0.1, BESIDE, { standsFor: 20 }))
const withRare = (thing: Thing, rare: string, from: number): readonly PretendAd[] => [
  sells(thing, 1, [rare, ...JUNK], { instant: false }),
  ...[0, 1, 2, 3, 4, 5].map((more) => sells(thing, from + more, [rare, ...JUNK]))
]

const RARES = [
  [AMULET, '+1 to Level of all Skills'],
  [AMULET, '+3 to Level of all Minion Skills'],
  [AMULET, '+4 to Level of all Spell Skills'],
  [BELT, "Minions' Strikes have Melee Splash"]
] as const

it.each(RARES)(
  '%o with %s and no equal is worth at least what its line asks',
  async (thing, rare) => {
    const text = textOf(thing, [rare, WHOLE])
    const { worth, searches, low } = await valueOf(text, [
      ...poor(thing),
      ...withRare(thing, rare, 20)
    ])
    expect(searches).toBe(2)
    expect(low).toBeGreaterThanOrEqual(20)
    expect(worth.atLeast).toBe(true)
    expect(worth).not.toHaveProperty('sale')
    // The rare line alone, as much of it as the item has, and only of who sells at once.
    expect(asked(worth.search)).toEqual([
      [idOf(rare), rare.startsWith('+') ? Number(rare[1]) : undefined]
    ])
    expect(worth.search.status).toEqual({ option: 'securable' })
  }
)

it.each([
  ['corrupted ones', { corrupted: true }],
  ['ten ads of one seller', { seller: 'Pretend bait' }]
])('its rare line is not told by %s', async (_, bait) => {
  const [thing, rare] = RARES[1]
  const { searches, low } = await valueOf(textOf(thing, [rare, WHOLE]), [
    ...Array.from({ length: 10 }, () => sells(thing, 2, [rare, ...JUNK], bait)),
    ...withRare(thing, rare, 20)
  ])
  expect(searches).toBe(2)
  expect(low).toBeGreaterThanOrEqual(20)
})

it.each([RARES[0], RARES[3]])(
  '%o with %s and two more that pay is not told by those with the rare line alone',
  async (thing, rare) => {
    const best = thing === AMULET ? '+48 to Spirit' : '31% increased Rarity of Items found'
    const { searches, low } = await valueOf(textOf(thing, [rare, best, BESIDE[0]]), [
      ...Array.from({ length: 10 }, () => sells(thing, 5, [rare, ...JUNK])),
      ...[55, 56, 57, 58, 59].map((chaos) => sells(thing, chaos, [rare, best, ...JUNK])),
      ...[55, 56, 57, 58, 59].map((chaos) => sells(thing, chaos, [rare, BESIDE[0], ...JUNK]))
    ])
    expect(searches).toBe(2)
    expect(low).toBeGreaterThanOrEqual(55)
  }
)

it('nor is one whose second line beside it pays little', async () => {
  const [thing, rare] = RARES[0]
  const { searches, low } = await valueOf(textOf(thing, [rare, ...BESIDE]), [
    ...Array.from({ length: 10 }, () => sells(thing, 5, [rare, ...JUNK])),
    ...[55, 56, 57, 58, 59].map((chaos) => sells(thing, chaos, [rare, BESIDE[0], ...JUNK]))
  ])
  expect(searches).toBe(2)
  expect(low).toBeGreaterThanOrEqual(55)
})

it('a closer look at one with a rare line is one search and no more', () => {
  const item = linesOfItem(textOf(AMULET, [RARES[1][1], BESIDE[0]]))!
  const of = valueSearch(item, readTradeStats(STATS_FILE))!
  expect(secondSearch(of, { total: 5 }, () => 1)?.isRare).toBe(true)
  for (const how of ['looser', 'tighter'] as const) {
    const closer = closerOne(of, { how, query: of.closer![how] })
    expect(secondSearch(closer, { total: 5 }, () => 1)).toBeNull()
  }
})

it('spends no search on the floor when enough equals came', async () => {
  const [thing, rare] = RARES[1]
  const lines = [rare, ...BESIDE]
  const equals = [40, 41, 42, 43, 44, 45].map((chaos) =>
    sells(thing, chaos, lines, { standsFor: 5 })
  )
  const { worth, searches, low } = await valueOf(textOf(thing, lines), [
    ...equals,
    ...withRare(thing, rare, 20)
  ])
  expect(searches).toBe(1)
  expect(low).toBeCloseTo(40)
  expect(worth.atLeast).toBeUndefined()
})

it('has no floor with less of the line than people pay for by itself', async () => {
  const rare = '+2 to Level of all Minion Skills'
  const { worth } = await copied(textOf(AMULET, [rare, ...BESIDE]), withRare(AMULET, rare, 20))
  expect(worth?.is).toBe('none')
})

const RANGE: Range = {
  is: 'range',
  low: 2,
  high: 3,
  currency: 'chaos',
  trust: 'medium',
  why: 'few-alike',
  sellers: 4,
  sale: { quick: 2, patient: 3 },
  also: [{ low: 36, high: 54, currency: 'exalted' }],
  total: 4,
  at: NOW,
  league: 'Pretend League',
  search: { status: { option: 'securable' }, stats: [], filters: { type_filters: { filters: {} } } }
}
it('that disagrees with the rest is only from so much up, and never less than the cheapest', () => {
  const second: Answer = {
    total: 3,
    listed: [
      { amount: 1, currency: 'exalted', instant: false },
      { amount: 0.5, currency: 'divine', instant: true },
      { amount: 30, currency: 'chaos', instant: true }
    ]
  }
  const query: TradeQuery = { ...RANGE.search, stats: [{ type: 'and', filters: [{ id: 'rare' }] }] }
  const next = { how: 'rare', isRare: true, query } as const
  const rateOf = (coin: string): number | null =>
    ({ exalted: 1, chaos: 18, divine: 360 })[coin] ?? null
  const held = heldByRareLine(RANGE, next, second, rateOf)
  expect(held).toMatchObject({
    low: 10,
    high: 10,
    atLeast: true,
    trust: 'low',
    also: [{ low: 180, high: 180, currency: 'exalted' }],
    // The price is of an ad of that search.
    search: query,
    total: 3
  })
  expect(held).not.toHaveProperty('sale')
  // Already above it, it is the value it was.
  expect(heldByRareLine({ ...RANGE, low: 12, high: 14 }, next, second, rateOf)).toMatchObject({
    low: 12,
    high: 14,
    trust: 'medium'
  })
})

const wand = (chaos: number, ...lines: readonly string[]): PretendAd =>
  sells(WAND, chaos, [LEVEL, ...lines, '+20 to maximum Mana'])
it.each([
  ['spell damage', '72% increased Spell Damage'],
  ['damage as extra', 'Gain 20% of Damage as Extra Cold Damage']
])(
  'a wand with the level, %s and speed is not told by those without one of them',
  async (_, own) => {
    const { searches, low } = await valueOf(
      textOf(WAND, [LEVEL, own, '22% increased Cast Speed']),
      [
        ...Array.from({ length: 10 }, () => wand(0.5, own)),
        ...Array.from({ length: 10 }, () => wand(0.5, '22% increased Cast Speed')),
        ...Array.from({ length: 10 }, () => wand(0.5)),
        ...[10, 11, 12, 13].map((chaos) => wand(chaos, own, '19% increased Cast Speed'))
      ]
    )
    expect(searches).toBe(2)
    expect(low).toBeGreaterThanOrEqual(10)
  }
)

const withoutOne = (chaos: number): readonly PretendAd[] =>
  Array.from({ length: 9 }, (_, more) => wand(chaos + more * 0.1, TRIO[1]!))

it('a wand with the three and nobody else is worth from what those without one of them ask', async () => {
  const { worth, searches, low } = await valueOf(textOf(WAND, TRIO), withoutOne(12))
  expect(searches).toBe(2)
  expect(low).toBeGreaterThanOrEqual(12)
  expect(worth.atLeast).toBe(true)
  expect(worth).not.toHaveProperty('sale')
  expect(worth.lacks).toContainEqual({ is: 'line', text: TRIO[2] })
})

it('those without one of the three never close the price, also when all else is the same', async () => {
  const lines = [...TRIO, '+120 to maximum Mana']
  const { worth, searches } = await valueOf(
    textOf(WAND, lines),
    Array.from({ length: 30 }, () => sells(WAND, 12, [LEVEL, TRIO[1]!, lines[3]!]))
  )
  expect(searches).toBe(2)
  expect(worth.atLeast).toBe(true)
})

it('one wand alone with the three does not close the price', async () => {
  const { worth, searches } = await valueOf(textOf(WAND, TRIO), [
    ...withoutOne(12),
    sells(WAND, 900, TRIO)
  ])
  expect(searches).toBe(2)
  expect(worth.atLeast).toBe(true)
  expect(worth.trust).toBe('low')
  expect(worth).not.toHaveProperty('sale')
})

it('with much else that pays, those with only the rare line do not bring it down', async () => {
  const rare = '+3 to Level of all Minion Skills'
  const { searches, low } = await valueOf(
    textOf(AMULET, [
      rare,
      '+50 to Spirit',
      '58% increased Critical Damage Bonus',
      '37% increased Critical Hit Chance',
      '+188 to maximum Life'
    ]),
    [
      ...withRare(AMULET, rare, 2),
      ...[50, 51, 52, 53, 54].map((chaos) =>
        sells(AMULET, chaos, [
          rare,
          '+42 to Spirit',
          '48% increased Critical Damage Bonus',
          '31% increased Critical Hit Chance',
          '+156 to maximum Life'
        ])
      )
    ]
  )
  expect(searches).toBe(2)
  expect(low).toBeGreaterThanOrEqual(50)
})

it('knows the rare line of an item copied in Portuguese', async () => {
  const text = `Classe do Item: Amuletos
Raridade: Raro
Sussurro Inventado
Amuleto Estelar
--------
Nível do Item: 82
--------
+3 ao nível de todas as habilidades de lacaio
+2 ao nível de todas as habilidades de projétil`
  const { worth, searches, low } = await valueOf(
    text,
    withRare(AMULET, '+3 to Level of all Minion Skills', 20)
  )
  expect(searches).toBe(2)
  expect(low).toBeGreaterThanOrEqual(20)
  expect(worth.atLeast).toBe(true)
})

it('of the curve does not go below what the rare line asks', async () => {
  const [thing, rare] = RARES[1]
  const said = {
    low: 1,
    middle: 2,
    high: 3,
    trust: 'high',
    from: 'both',
    isApart: false,
    isLeast: false,
    isStale: false
  } as const
  const curve = {
    first: async () => null,
    together: async () => said,
    keep: async () => {},
    erase: async () => {}
  }
  const { low } = await valueOf(
    textOf(thing, [rare, WHOLE]),
    withRare(thing, rare, 20).slice(0, 4),
    {
      curve
    }
  )
  expect(low).toBeCloseTo(20)
})

it('of a focus the shield counts, also when all of it is of the base', async () => {
  const lines = ['+1 to Level of all Spell Skills', '18% increased Cast Speed']
  const { low } = await valueOf(textOf(FOCUS, lines, 135), [
    ...Array.from({ length: 25 }, () => sells(FOCUS, 3, lines, { es: 80 })),
    ...[6, 6.2, 6.4, 6.6, 6.8].map((chaos) => sells(FOCUS, chaos, lines, { es: 170, standsFor: 5 }))
  ])
  expect(low).toBeGreaterThanOrEqual(6)
})

it('a line that is not understood still leaves the value open', async () => {
  const [thing, rare] = RARES[1]
  const strange = 'Pretend Beetles sing 7% louder'
  const { worth } = await valueOf(textOf(thing, [rare, WHOLE, strange]), withRare(thing, rare, 20))
  expect(worth.atLeast).toBe(true)
  expect(worth.lacks).toContainEqual({ is: 'line', text: strange })
})

it('does not say a floor of next to nothing of one with another line that makes it', async () => {
  const [thing, rare] = RARES[0]
  const { worth } = await copied(
    textOf(thing, [rare, '+3 to Level of all Spell Skills']),
    withRare(thing, rare, 1)
  )
  expect(worth?.is).toBe('unsure')
})

it('of a focus the shield never brings the value down', async () => {
  const [level, speed] = ['+1 to Level of all Spell Skills', '18% increased Cast Speed']
  const { low } = await valueOf(textOf(FOCUS, [level, speed], 135), [
    ...[18, 18.5, 19, 19.5, 20].map((chaos) => sells(FOCUS, chaos, [level, speed], { es: 80 })),
    ...[5, 5.2, 5.4].map((chaos) =>
      sells(FOCUS, chaos, [level, '14% increased Cast Speed'], { es: 135 })
    )
  ])
  expect(low).toBeGreaterThanOrEqual(18)
})

it('however few have the three, those without one of them are asked for too', () => {
  const of = valueSearch(linesOfItem(textOf(WAND, TRIO))!, readTradeStats(STATS_FILE))!
  expect(of.query.stats).toHaveLength(3)
  for (const total of [0, 1, 2, 5]) {
    const next = secondSearch(of, { total }, () => 1)
    expect(next?.query.stats).toHaveLength(2)
    // With two or more, the price may be closed.
    expect(next?.isAnyWand).toBe(total <= 1 ? true : undefined)
  }
})
