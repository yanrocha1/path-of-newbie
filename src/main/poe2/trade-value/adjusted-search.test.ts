import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AdjustedFound, CopiedAdjusting, ForSale } from '../../../shared/poe2/copied-item'
import { UNWORN_ITEMS } from '../../../shared/poe2/copied-item/any-item.test-support'
import { TABLETS } from '../../../shared/poe2/copied-item/tablets.test-support'
import {
  isAdjustable,
  readBaseFacts,
  readTradeStats,
  readUniqueRolls,
  type AdjustChoice,
  type CopiedWorth,
  type TradeQuery
} from '../../../shared/poe2/trade'
import { ad, found, limitHeaders, openPretendSite, read } from './pretend-trade-site.test-support'
import realAnswer from './real-trade-answer.test-fixture.json'
import { NO_LIMITS } from './trade-limits'
import { createTradeSite } from './trade-site'
import { createTradeValueDesk } from './trade-value-desk'

const DATA = resolve(import.meta.dirname, '../../../../resources/pob-engine/pob/src/Data')
const allOf = (folder: string): string[] =>
  readdirSync(resolve(DATA, folder))
    .filter((name) => name.endsWith('.lua'))
    .map((name) => readFileSync(resolve(DATA, folder, name), 'utf8'))
const STATS = readTradeStats(readFileSync(resolve(DATA, 'TradeSiteStats.lua'), 'utf8'))
const UNIQUES = readUniqueRolls(allOf('Uniques'))
const BASES = readBaseFacts(allOf('Bases'))
const START = Date.parse('2030-01-01T12:00:00Z')
const RATES: Readonly<Record<string, number>> = { exalted: 1, divine: 200, chaos: 10 }

const piece = (itemClass: string, rarity: string, name: string, ...rest: string[]): string =>
  [`Item Class: ${itemClass}`, `Rarity: ${rarity}`, name, ...rest].join('\n')
const RULE = '--------'
const RING = piece(
  'Rings',
  'Rare',
  'Doom Loop\nSapphire Ring',
  RULE,
  'Item Level: 75',
  RULE,
  '+80 to maximum Life',
  '+35% to Fire Resistance',
  '8% increased Mana Regeneration Rate'
)
const UNREAD_RING = `${RING}\nInvented words nobody knows`
const ITEMS = {
  rare: RING,
  magic: piece(
    'Wands',
    'Magic',
    'Attuned Wand of Pretending',
    RULE,
    'Item Level: 80',
    RULE,
    '60% increased Spell Damage',
    '12% increased Cast Speed'
  ),
  unique: piece(
    'Belts',
    'Unique',
    'Headhunter\nHeavy Belt',
    RULE,
    'Item Level: 80',
    RULE,
    '+45 to maximum Life',
    '+30 to Strength',
    '+30 to Dexterity',
    'When you kill a Rare monster, you gain its Modifiers for 60 seconds'
  ),
  jewel: piece(
    'Jewels',
    'Rare',
    'Doom Eye\nSapphire',
    RULE,
    'Item Level: 80',
    RULE,
    '12% increased Cold Damage',
    '10% increased maximum Energy Shield'
  ),
  armour: piece(
    'Helmets',
    'Rare',
    'Doom Veil\nVisored Helm',
    RULE,
    'Armour: 320 (augmented)',
    RULE,
    'Item Level: 75',
    RULE,
    '60% increased Armour',
    '30% reduced Attribute Requirements'
  ),
  weapon: piece(
    'Bows',
    'Rare',
    'Fate Song\nWarmonger Bow',
    RULE,
    'Physical Damage: 100-180 (augmented)',
    'Attacks per Second: 1.40 (augmented)',
    RULE,
    'Requires: Level 77',
    RULE,
    'Item Level: 80',
    RULE,
    '120% increased Physical Damage',
    '+3 to Level of all Projectile Skills'
  ),
  waystone: UNWORN_ITEMS.waystone.en,
  tablet: TABLETS.magic.en
}
const line = (id: string, value?: object) => ({
  type: 'count',
  value: { min: 1 },
  filters: [{ id, ...(value && { value }) }]
})

let site: Awaited<ReturnType<typeof openPretendSite>>
let clock: number
let kept: unknown[]

const open = (fetchFn?: typeof fetch) =>
  createTradeValueDesk({
    site: createTradeSite(site.address, fetchFn),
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
    },
    curve: {
      first: async () => null,
      together: async () => null,
      keep: async (...raw: unknown[]) => {
        kept.push(raw)
      },
      erase: async () => {}
    } as never
  })
type Desk = ReturnType<typeof open>
/** Each with what the item has; the sum of the resistances is none of them. */
const EVERY_LINE = Symbol('every line of the item')
const everyLine = async (desk: Desk, text: string, missed?: readonly string[]) =>
  ((await desk.linesOf(text, missed)) ?? [])
    .filter(({ cannot, number, value }) => !cannot && number !== 'resistance' && value !== 0)
    .map(({ key, value }): AdjustChoice => ({ key, min: value }))
const press = async (desk: Desk, text: string, choice: unknown, missed?: readonly string[]) => {
  const said: CopiedAdjusting[] = []
  const { signal } = new AbortController()
  const wanted = choice === EVERY_LINE ? await everyLine(desk, text, missed) : choice
  const came = await desk.adjusted(text, wanted, signal, (now) => said.push(now), missed)
  return { came, said }
}
const copy = async (desk: Desk, text: string): Promise<CopiedWorth | undefined> => {
  const told: CopiedWorth[] = []
  await desk.of(text, new AbortController().signal, (worth) => told.push(worth))
  return told.at(-1)
}
const asCounted = async (desk: Desk, text: string): Promise<AdjustChoice[]> =>
  (await desk.linesOf(text))!.filter(({ counted }) => counted).map(({ key, min }) => ({ key, min }))
const searches = (): TradeQuery[] =>
  site.asked
    .filter(({ method }) => method === 'POST')
    .map(({ body }) => (body as { query: TradeQuery }).query)

beforeEach(async () => {
  site = await openPretendSite()
  clock = START
  kept = []
  site.replies.search = found(4, 150)
  site.replies.fetch = read(
    ad(5, 'exalted'),
    ad(5.2, 'exalted'),
    ad(5.5, 'exalted'),
    ad(5.6, 'exalted')
  )
})
afterEach(() => site.close())

describe('the lines to choose from', () => {
  it.each(Object.entries(ITEMS))(
    'of a %s come marked as the app searched, and unchanged they ask the very same',
    async (_, text) => {
      const desk = open()
      await copy(desk, text)
      const [own] = searches()
      const before = searches().length
      await press(desk, text, await asCounted(desk, text))
      const mine = searches()[before]!
      const inOrder = ({ stats }: TradeQuery) =>
        stats.map((group) => JSON.stringify(group)).toSorted()
      expect(inOrder(mine)).toEqual(inOrder(own!))
      expect({ ...mine, stats: [] }).toEqual({ ...own, stats: [] })
      expect(mine.status).toEqual({ option: 'securable' })
    }
  )

  it.each([UNWORN_ITEMS.currency.en, UNWORN_ITEMS.essence.en, UNWORN_ITEMS.rune.en])(
    'are of nothing that comes in piles',
    async (text) => {
      expect(isAdjustable(text)).toBe(false)
      expect(await open().linesOf(text)).toBeNull()
    }
  )

  it('follow the search the value came from, not only the first one', async () => {
    const query = {
      status: { option: 'securable' },
      stats: [line('explicit.stat_3299347043', { min: 60 })],
      filters: { type_filters: { filters: {} } }
    } as TradeQuery
    const lines = await open().linesOf(RING, [], query)
    expect(lines!.filter(({ counted }) => counted)).toMatchObject([
      { key: 'line # to maximum life', min: 60 }
    ])
  })
})

const BASE_RING = RING.replace(
  `${RULE}\n+80`,
  `${RULE}\n+25% to Cold Resistance (implicit)\n${RULE}\n+80`
).concat('\n+31% to Cold Resistance')
const OWN = [
  '+80 to maximum Life',
  '+35% to Fire Resistance',
  '8% increased Mana Regeneration Rate',
  '+31% to Cold Resistance'
]
const selling = (explicitMods: string[], implicitMods: string[] = [], more: object = {}) => {
  const { item, ...rest } = ad(5, 'exalted') as { item: object }
  return { ...rest, item: { ...item, explicitMods, implicitMods, ...more } }
}
const adsOf = async (text: string, choice: unknown, ...sold: object[]) => {
  site.replies.fetch = read(...sold)
  return (await press(open(), text, choice)).came as AdjustedFound
}

describe('what an ad is beside the whole item', () => {
  const cold = ['+25% to Cold Resistance']

  it('is the same only with every line asked for, read, and none besides', async () => {
    const { ads } = await adsOf(
      BASE_RING,
      EVERY_LINE,
      selling(OWN, cold),
      selling([...OWN, '+45% to Chaos Resistance', '16% increased Cast Speed'], cold),
      selling(OWN),
      selling(OWN.slice(1), cold),
      selling(OWN, cold, { enchantMods: ['20% increased Mana Regeneration Rate'] }),
      // Whoever buys puts their own.
      selling(OWN, cold, { runeMods: ['+12% to Chaos Resistance'] })
    )
    expect(ads.map(({ isWhole, more }) => [isWhole, more])).toEqual([
      [true, []],
      [false, ['+45% to Chaos Resistance', '16% increased Cast Speed']],
      [false, []],
      [false, []],
      [false, ['20% increased Mana Regeneration Rate']],
      [true, []]
    ])
  })

  it('is not known to be the same with a line left out or not understood', async () => {
    const own = OWN.slice(0, 3)
    const choice = [
      { key: 'line #% to fire resistance', min: 35 },
      { key: 'line #% increased mana regeneration rate', min: 8 }
    ]
    const poor = selling(['+10 to maximum Life', ...own.slice(1)])
    expect((await adsOf(RING, choice, poor)).ads).toMatchObject([{ isWhole: false, more: [] }])
    const { ads: unread } = await adsOf(UNREAD_RING, EVERY_LINE, selling(own))
    expect(unread).toMatchObject([{ isWhole: false, more: [] }])
  })

  it('does not say that an ad has more while a line of the item was not understood', async () => {
    const said = 'Velocidade inventada aumentada em 16%'
    const own = OWN.slice(0, 3)
    const sold = [...own, '16% increased Cast Speed']
    site.replies.fetch = read(selling(sold))
    const missed = await press(open(), `${RING}\n${said}`, EVERY_LINE, [said])
    expect((missed.came as AdjustedFound).ads).toMatchObject([{ isWhole: false, more: [] }])
    // With all of it understood, it does.
    const { ads } = await adsOf(RING, EVERY_LINE, selling(sold))
    expect(ads).toMatchObject([{ isWhole: false, more: ['16% increased Cast Speed'] }])
  })

  it('says so of a unique too', async () => {
    const said = 'Quando inventa, ganha o que inventou'
    site.replies.fetch = read(selling(['+45 to maximum Life', 'Invented words of the site']))
    const { came } = await press(open(), `${ITEMS.unique}\n${said}`, EVERY_LINE, [said])
    expect((came as AdjustedFound).ads).toMatchObject([{ isWhole: false, more: [] }])
  })

  it('takes nothing of a waystone for more, but for a number the other does not show', async () => {
    const mods = [
      '25% increased Quantity of Items found in Map',
      'Monsters deal 28% of Damage as Extra Cold',
      'Players are Cursed with Enfeeble'
    ]
    const shows = (...labels: [string, string][]) => ({
      properties: labels.map(([name, value]) => ({ name, values: [[value, 0]] }))
    })
    const own = [
      ['Revives Available', '3'],
      ['Waystone Drop Chance', '+45%']
    ] satisfies [string, string][]
    const { ads } = await adsOf(
      ITEMS.waystone,
      EVERY_LINE,
      selling(mods, [], shows(...own)),
      selling(mods, [], shows(...own, ['Pack Size', '+20%']))
    )
    expect(ads.map(({ isWhole, more }) => [isWhole, more])).toEqual([
      [true, []],
      [false, []]
    ])
  })
})

describe('what is for sale in the search of the value', () => {
  it('is what that search already found, and says what an ad came without', async () => {
    const own = OWN.slice(0, 3)
    site.replies.fetch = read(selling(own), selling(own.slice(1)))
    const desk = open()
    const worth = await copy(desk, RING)
    const asked = site.asked.length
    const came = (await desk.forSaleOf(RING, worth)) as ForSale
    expect(site.asked).toHaveLength(asked)
    expect(came.chose.map(({ key }) => key)).toContain('line # to maximum life')
    expect(came.ads.map(({ lacks = [] }) => lacks)).toEqual([[], ['line # to maximum life']])
    expect(came).not.toHaveProperty('worth')
  })

  it('is never of another search than the one that is told', async () => {
    const desk = open()
    const other = ITEMS.waystone.replace(
      /(\d+)% increased/,
      (_, more: string) => `${+more + 1}% increased`
    )
    expect(other).not.toBe(ITEMS.waystone)
    site.replies.search = found(0)
    const none = await copy(desk, ITEMS.waystone)
    expect(none?.is).toBe('none')
    site.replies.search = found(4, 12)
    site.replies.fetch = read(...[5, 5.2, 5.5, 5.6].map((one) => ad(one, 'exalted')))
    const { signal } = new AbortController()
    await desk.closer(ITEMS.waystone, none as never, signal)
    clock += 25 * 60_000
    site.replies.search = found(0)
    const worth = await copy(desk, other)
    expect(worth).toMatchObject({ is: 'range', total: 12 })
    expect(await desk.forSaleOf(other, worth)).toMatchObject({ total: 12 })
    clock += 6 * 60_000
    expect(await desk.forSaleOf(other, worth)).toBeNull()
  })

  it('without a price that can be compared, is of the search that did find some', async () => {
    let asked = 0
    site.replies.search = () => ((asked += 1) === 1 ? found(0) : found(3, 3))
    site.replies.fetch = read(...[1, 2, 3].map((one) => ad(one, 'a-coin-nobody-knows')))
    const desk = open()
    const worth = await copy(desk, RING)
    expect(searches()).toHaveLength(2)
    expect(worth).toMatchObject({ is: 'no-price', search: searches()[1] })
    expect(await desk.forSaleOf(RING, worth)).toMatchObject({ total: 3 })
  })

  it('is not known without that search, nor of what has no lines', async () => {
    expect(await open().forSaleOf(RING, undefined)).toBeNull()
    expect(await open().forSaleOf(UNWORN_ITEMS.currency.en, undefined)).toBe('no-lines')
  })
})

describe('what the base gives', () => {
  const key = 'implicit #% to cold resistance'

  it('is a line apart from the same one of the item, asked for by its own name', async () => {
    const lines = await open().linesOf(BASE_RING)
    expect(lines!.filter(({ says }) => /Cold/.test(says[0]!) && says.length === 1)).toMatchObject([
      { key: 'line #% to cold resistance', value: 31, within: 'resistance' },
      { key, value: 25, within: 'resistance', isImplicit: true }
    ])
    const { ads } = await adsOf(BASE_RING, EVERY_LINE, selling(OWN, ['+22% to Cold Resistance']))
    expect(searches()[0]!.stats).toContainEqual(line('implicit.stat_4220027924', { min: 25 }))
    expect(searches()[0]!.stats).toContainEqual(line('explicit.stat_4220027924', { min: 31 }))
    expect(ads[0]!.has).toMatchObject({ 'line #% to cold resistance': 31, [key]: 22 })
  })

  it('stays when the item has the very same line of its own', async () => {
    const lines = await open().linesOf(BASE_RING.replace('+31%', '+25%'))
    expect(lines!.filter(({ says }) => says.join() === '+25% to Cold Resistance')).toHaveLength(2)
  })

  it('is there once when it was not understood', async () => {
    const said = '+25% ao frio inventado (implicit)'
    const text = BASE_RING.replace('+25% to Cold Resistance (implicit)', said)
    const lines = await open().linesOf(text, [said])
    expect(lines!.filter(({ says }) => says[0]!.includes('inventado'))).toMatchObject([
      { says: ['+25% ao frio inventado'], cannot: true, isUnread: true, isImplicit: true }
    ])
  })

  it('left out of the search, makes the value only from a price up', async () => {
    const life = { key: 'line # to maximum life', min: 80 }
    const sold = [90, 91, 92, 93].map(() => selling(['+99 to maximum Life', ...OWN.slice(1)]))
    const { worth: out } = await adsOf(BASE_RING, [life], ...sold)
    expect(out).toMatchObject({
      atLeast: true,
      lacks: [{ is: 'line', text: '+25% to Cold Resistance' }]
    })
    // Asked for by itself or in the sum of them, it is in.
    for (const own of [
      { key, min: 25 },
      { key: 'resistance', min: 91 }
    ]) {
      const { worth } = await adsOf(BASE_RING, [life, own], ...sold)
      expect(worth).toMatchObject({ is: 'range' })
      expect(worth).not.toHaveProperty('atLeast')
    }
  })
})

describe('a search with the lines the person chose', () => {
  it.each<[keyof typeof ITEMS, AdjustChoice[], unknown[], object]>([
    [
      'rare',
      [{ key: 'line #% increased mana regeneration rate', min: 5 }],
      [line('explicit.stat_789117908', { min: 5 })],
      {}
    ],
    [
      'unique',
      [{ key: 'line # to strength', min: 22 }],
      [line('explicit.stat_4080418644', { min: 22 })],
      {}
    ],
    [
      'armour',
      [
        { key: 'ar', min: 200 },
        { key: 'line #% reduced attribute requirements', min: 25 }
      ],
      // The site has it as an increase below zero.
      [line('explicit.stat_3639275092', { max: -25 })],
      { equipment_filters: { filters: { ar: { min: 200 } } } }
    ],
    [
      'weapon',
      [{ key: 'pdps', min: 150 }],
      [],
      { equipment_filters: { filters: { pdps: { min: 150 } } } }
    ],
    [
      'waystone',
      [
        { key: 'map_bonus', min: 30 },
        { key: 'line players are cursed with enfeeble', min: null }
      ],
      [line('explicit.stat_4103440490')],
      { map_filters: { filters: { map_bonus: { min: 30 } } } }
    ],
    [
      'tablet',
      [{ key: 'line #% increased gold found in map', min: 10 }],
      // Which tablet it is and its uses stay.
      [
        { type: 'and', filters: [{ id: 'implicit.stat_2369421690', value: { min: 10 } }] },
        line('explicit.stat_1276056105', { min: 10 })
      ],
      {}
    ]
  ])('of a %s asks for them and for nothing else', async (kind, choice, stats, filters) => {
    await press(open(), ITEMS[kind], choice)
    const [asked] = searches()
    expect(asked!.stats).toEqual(stats)
    const { equipment_filters: shown, map_filters: header } = asked!.filters
    expect({
      ...(shown && { equipment_filters: shown }),
      ...(header && { map_filters: header })
    }).toEqual(filters)
  })

  it('of the whole item asks once for every line, each from its own number up', async () => {
    await press(open(), UNREAD_RING, EVERY_LINE)
    expect(searches().map(({ stats }) => stats)).toEqual([
      [
        line('explicit.stat_3299347043', { min: 80 }),
        line('explicit.stat_3372524247', { min: 35 }),
        line('explicit.stat_789117908', { min: 8 })
      ]
    ])
  })

  it('asks for no more than the most the person said', async () => {
    await press(open(), RING, [{ key: 'line # to maximum life', min: 70, max: 90 }])
    await press(open(), ITEMS.armour, [
      { key: 'line #% reduced attribute requirements', min: 25, max: 35 }
    ])
    expect(searches().map(({ stats }) => stats)).toEqual([
      [line('explicit.stat_3299347043', { min: 70, max: 90 })],
      [line('explicit.stat_3639275092', { min: -35, max: -25 })]
    ])
    const wrong = [{ key: 'line # to maximum life', min: 70, max: 60 }]
    expect((await press(open(), RING, wrong)).came).toBeNull()
    expect(searches()).toHaveLength(2)
  })

  it.each<[Omit<AdjustChoice, 'key'>, object | undefined]>([
    [
      { min: 72, max: 88 },
      { min: 72, max: 88 }
    ],
    [{ min: null, max: 88 }, { max: 88 }],
    [{ min: 72 }, { min: 72 }],
    [{ min: null }, undefined]
  ])('with %j asks for that and no other limit', async (limits, value) => {
    await press(open(), RING, [{ key: 'line # to maximum life', ...limits }])
    expect(searches()[0]!.stats).toEqual([
      { ...line('explicit.stat_3299347043'), filters: [expect.anything()] }
    ])
    expect(searches()[0]!.stats[0]!.filters[0]!.value).toEqual(value)
  })

  it('has the ads from the cheapest up, whatever the coin, and never who sells them', async () => {
    site.replies.fetch = read(
      ad(1, 'divine', true, 'InventedSeller#1'),
      ad(30, 'exalted', true, 'InventedSeller#2'),
      ad(2, 'chaos', true, 'InventedSeller#3'),
      ad(1, 'exalted', false, 'InventedSeller#4')
    )
    const { came } = await press(open(), RING, EVERY_LINE)
    const { ads, total } = came as AdjustedFound
    expect(ads.map(({ amount, currency }) => [amount, currency])).toEqual([
      [2, 'chaos'],
      [30, 'exalted'],
      [1, 'divine']
    ])
    expect(total).toBe(150)
    expect(ads[0]!.listedAt).toBe(Date.parse('2030-01-01T00:00:00Z'))
    expect(JSON.stringify(came)).not.toMatch(/InventedSeller|seller"/)
  })

  it('with none for sale says which line to try without: the one people pay the least for', async () => {
    site.replies.search = found(0)
    const { came } = await press(open(), RING, EVERY_LINE)
    expect(came).toMatchObject({
      total: 0,
      ads: [],
      tryWithout: 'line #% increased mana regeneration rate'
    })
    expect((came as AdjustedFound).chose).toHaveLength(3)
    // With one line only there is nothing to try without.
    const one = await press(open(), RING, [{ key: 'line # to maximum life', min: 80 }])
    expect(one.came).not.toHaveProperty('tryWithout')
  })

  it('is from that price up for an item that is above all the ones for sale', async () => {
    const selling = (life: number) => (one: object) => {
      const { item, ...rest } = one as { item: object }
      return {
        ...rest,
        item: {
          ...item,
          explicitMods: [
            `+${life} to maximum Life`,
            '+35% to Fire Resistance',
            '8% increased Mana Regeneration Rate'
          ]
        }
      }
    }
    const choice = [{ key: 'line # to maximum life', min: 60 }]
    const four = [ad(5, 'exalted'), ad(5, 'exalted'), ad(5.5, 'exalted'), ad(6, 'exalted')]
    site.replies.fetch = read(...four.map(selling(70)))
    const above = await press(open(), RING, choice)
    expect(above.came).toMatchObject({ worth: { is: 'range', atLeast: true } })
    expect((above.came as AdjustedFound).ads[0]!.has).toEqual({ 'line # to maximum life': 70 })
    site.replies.fetch = read(...four.map(selling(90)))
    const among = await press(open(), RING, choice)
    expect((among.came as AdjustedFound).worth).not.toHaveProperty('atLeast')
  })

  it('is one search and one reading for each press, and none for the same choice again', async () => {
    const desk = open()
    const choice = [{ key: 'line # to maximum life', min: 40 }]
    const first = await press(desk, RING, choice)
    expect(first.came).toMatchObject({
      worth: { is: 'range', low: 5, currency: 'exalted', total: 150 },
      chose: [{ key: 'line # to maximum life', min: 40, says: ['+80 to maximum Life'] }]
    })
    expect(site.asked.map(({ method }) => method)).toEqual(['POST', 'GET'])
    expect((await press(desk, RING, choice)).came).toEqual(first.came)
    expect(site.asked).toHaveLength(2)
    // The next one waits its turn like any other, and says until when.
    const { said } = await press(desk, RING, [{ key: 'line # to maximum life', min: 41 }])
    expect(said[0]).toEqual({ is: 'queued', until: START + 2000 })
    expect(site.asked).toHaveLength(4)
    for (const { headers } of site.asked) {
      expect(headers).not.toHaveProperty('cookie')
      expect(headers).not.toHaveProperty('authorization')
    }
  })

  it('never makes a second search by itself, however few came', async () => {
    site.replies.search = found(1, 1)
    site.replies.fetch = read(ad(5, 'exalted'))
    await press(open(), RING, [{ key: 'line # to maximum life', min: 40 }])
    expect(searches()).toHaveLength(1)
  })

  it('says until when the site wants a pause, and asks nothing before', async () => {
    const desk = open()
    site.replies.search = {
      status: 429,
      headers: { ...limitHeaders('search', '6:10:60'), 'Retry-After': '60' }
    }
    const choice = [{ key: 'line # to maximum life', min: 40 }]
    const { came } = await press(desk, RING, choice)
    expect(came).toMatchObject({ is: 'wait' })
    expect((came as { until: number }).until).toBeGreaterThanOrEqual(START + 60_000)
    expect((await press(desk, RING, choice)).came).toEqual(came)
    expect(site.asked).toHaveLength(1)
    clock = (came as { until: number }).until + 1000
    site.replies.search = found(4, 150)
    expect((await press(desk, RING, choice)).came).toMatchObject({ worth: { is: 'range' } })
  })

  it('is only from a price up while a line of the item is not understood, and never asks for it', async () => {
    const desk = open()
    const lines = await desk.linesOf(UNREAD_RING)
    expect(lines!.at(-1)).toMatchObject({
      says: ['Invented words nobody knows'],
      counted: false,
      cannot: true,
      isUnread: true
    })
    const life = { key: 'line # to maximum life', min: 40 }
    expect((await press(desk, RING, [life])).came).not.toHaveProperty('worth.atLeast')
    expect((await press(desk, UNREAD_RING, [life])).came).toMatchObject({
      worth: { atLeast: true, trust: 'low', lacks: [{ text: 'Invented words nobody knows' }] }
    })
    const before = site.asked.length
    expect((await press(desk, UNREAD_RING, [life, { ...lines!.at(-1), min: 1 }])).came).toBeNull()
    expect(site.asked).toHaveLength(before)
  })

  it('does not take the line every unique of that name has for one that may be worth more', async () => {
    const { came } = await press(open(), ITEMS.unique, [{ key: 'line # to maximum life', min: 40 }])
    expect(came).toMatchObject({ worth: { is: 'range', low: 5 } })
    expect(came).not.toHaveProperty('worth.atLeast')
  })

  it.each([
    [[]],
    [null],
    [[null]],
    [[{ key: 'line # to maximum mana', min: 5 }]],
    [[{ key: 'line # to maximum life', min: 0 }]],
    [[{ key: 'line # to maximum life', min: Infinity }]],
    [[{ key: 'line # to maximum life', min: '40' }]],
    [[{ key: 'line # to maximum life' }]],
    [
      [
        { key: 'line # to maximum life', min: 5 },
        { key: 'line # to maximum life', min: 6 }
      ]
    ]
  ])('takes nothing that is not of the item: %j', async (choice) => {
    expect((await press(open(), RING, choice)).came).toBeNull()
    expect(site.asked).toEqual([])
  })

  it('teaches the app nothing: neither its own value nor what it keeps of the ads', async () => {
    const desk = open()
    site.replies.fetch = read(...[90, 91, 92, 93].map((amount) => ad(amount, 'exalted')))
    const choice = await asCounted(desk, RING)
    expect((await press(desk, RING, choice)).came).toMatchObject({ worth: { low: 90 } })
    // Refused as wrong, it takes no filter away from the searches of the app.
    site.replies.search = { status: 400, body: { error: { code: 2, message: 'Invalid query' } } }
    clock += 60_000
    expect((await press(desk, ITEMS.tablet, await asCounted(desk, ITEMS.tablet))).came).toEqual({
      is: 'failed',
      why: 'bad-search'
    })
    expect(kept).toEqual([])
    site.replies.search = found(4, 150)
    site.replies.fetch = read(...[5, 5.2, 5.5, 5.6].map((amount) => ad(amount, 'exalted')))
    clock += 60_000
    expect(await copy(desk, RING)).toMatchObject({ is: 'range', low: 5 })
    clock += 60_000
    await copy(desk, ITEMS.tablet)
    expect(JSON.stringify(searches().at(-1))).toContain('implicit.stat_2369421690')
    expect(kept).not.toEqual([])
  })

  it('without internet says when to try again, and asks nobody before that', async () => {
    let isOn = false
    let asked = 0
    const desk = open(async (...given: Parameters<typeof fetch>) => {
      asked += 1
      if (!isOn) {
        throw new TypeError('fetch failed')
      }
      return fetch(...given)
    })
    const choice = await asCounted(desk, RING)
    // Once more by itself, two seconds later.
    const until = clock + 2_000 + 5_000
    const failed = { is: 'failed', why: 'lost', until }
    expect((await press(desk, RING, choice)).came).toEqual(failed)
    isOn = true
    clock = until - 1
    expect((await press(desk, RING, choice)).came).toEqual(failed)
    expect(asked).toBe(2)
    clock = until
    expect((await press(desk, RING, choice)).came).toMatchObject({ worth: { low: 5 } })
    expect(asked).toBe(4)
  })

  it('knows what is more than the item has', async () => {
    const aboveOf = async (text: string, key: string, min: number) => {
      const { came } = await press(open(), text, [{ key, min }])
      return came && 'chose' in came && came.chose[0]!.isAbove === true
    }
    const life = 'line # to maximum life'
    const less = 'line #% reduced attribute requirements'
    expect([await aboveOf(RING, life, 80), await aboveOf(RING, life, 81)]).toEqual([false, true])
    expect([await aboveOf(ITEMS.armour, less, 30), await aboveOf(ITEMS.armour, less, 31)]).toEqual([
      false,
      true
    ])
  })

  it('doubts a low value for a piece of high defence, without another number, and only for that piece', async () => {
    const helmet = (shield: number): string =>
      piece(
        'Helmets',
        'Rare',
        'Doom Cowl\nAncestral Tiara',
        RULE,
        'Quality: +20% (augmented)',
        `Energy Shield: ${shield} (augmented)`,
        RULE,
        'Item Level: 82',
        RULE,
        '+90 to maximum Life',
        '91% increased Energy Shield'
      )
    const desk = open()
    const choice = [{ key: 'line # to maximum life', min: 40 }]
    const plain = (await press(desk, helmet(200), choice)).came
    expect(plain).toMatchObject({ worth: { is: 'range', low: 5 } })
    expect(plain).not.toHaveProperty('worth.atLeast')
    // The same search, so what was kept answers it.
    expect((await press(desk, helmet(480), choice)).came).toMatchObject({
      worth: { low: 5, high: 5, atLeast: true, trust: 'low', why: 'near-best' }
    })
    expect((await press(desk, helmet(200), choice)).came).toEqual(plain)
    expect(searches()).toHaveLength(1)
    expect((await press(open(), helmet(480), choice)).came).toMatchObject({
      worth: { low: 5, high: 5, why: 'near-best' }
    })
  })

  it('reads the answer of the real site, kept from it', async () => {
    site.replies.search = realAnswer.search
    site.replies.fetch = realAnswer.fetch
    const { came } = await press(open(), RING, [{ key: 'line # to maximum life', min: 40 }])
    expect(came).toMatchObject({ worth: { is: 'range', low: 9, currency: 'divine', total: 180 } })
  })
})
