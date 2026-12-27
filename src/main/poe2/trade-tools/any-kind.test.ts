import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { PortugueseItems } from '../../../shared/poe2/copied-item/portuguese-data'
import { readTradeStats, type TradeQuery } from '../../../shared/poe2/trade'
import { namesInEnglish, offerIn, readStatTexts } from '../../../shared/poe2/trade-tools'
import { NO_LIMITS, type TradeLimits } from '../trade-value/trade-limits'
import { openPretendSite } from '../trade-value/pretend-trade-site.test-support'
import { createTradeSite } from '../trade-value/trade-site'
import { createTradeTurns } from '../trade-value/trade-turns'
import { createTradeValueDesk } from '../trade-value/trade-value-desk'
import type { PlayerNow } from './player-now'
import { idOf, market, type PretendItem } from './pretend-market.test-support'
import { createTradeTools } from './trade-tools'

const ROOT = join(import.meta.dirname, '../../../..')
/** The app's own lists: what is not on them cannot be asked for. */
const STATS = readFileSync(
  join(ROOT, 'resources/pob-engine/pob/src/Data/TradeSiteStats.lua'),
  'utf8'
)
const NAMES = namesInEnglish(
  JSON.parse(
    readFileSync(join(ROOT, 'src/main/poe2/item-language/data/portuguese.json'), 'utf8')
  ) as PortugueseItems
)
const stats = readTradeStats(STATS)
const texts = readStatTexts(STATS)
const START = Date.parse('2030-01-01T12:00:00Z')
const HOUR = 3_600_000
const LOW: PlayerNow = { level: 42, str: 20, dex: 60, int: 90, buildLevel: null }

let site: Awaited<ReturnType<typeof openPretendSite>>
let clock: number
beforeEach(async () => {
  site = await openPretendSite()
  clock = START
})
afterEach(() => site.close())

const RATES: Readonly<Record<string, number>> = { exalted: 1, divine: 200, chaos: 10 }

function open(isPriced = true, rates: typeof RATES = {}) {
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
    stats: async () => stats,
    uniques: async () => new Map([['megalomaniac\ndiamond', new Map()]]),
    inExalted: (currency: string) => rates[currency] ?? null,
    hasOldRates: () => false
  }
  const turns = createTradeTurns(outside)
  const run = createTradeTools({
    turns,
    texts: async () => texts,
    player: async () => LOW,
    value: createTradeValueDesk({ ...outside, ...known }, turns),
    inEnglish: async () => NAMES,
    ofPile: (name) =>
      isPriced && ['Divine Orb', 'Uncut Skill Gem (Level 19)'].includes(name)
        ? {
            is: 'price',
            amount: 2.5,
            currency: 'divine',
            also: [{ low: 500, high: 500, currency: 'exalted' }],
            uncertain: false,
            at: START - 2 * HOUR,
            league: 'Pretend League'
          }
        : null,
    ...known
  })
  return (args: object, tool = 'find_items_for_sale') => run(tool, args)
}
const sell = (...items: PretendItem[]) => {
  const all = market(items)
  Object.assign(site.replies, { search: all.search, fetch: all.fetch })
  return all
}
const searches = (): TradeQuery[] =>
  site.asked
    .filter(({ method }) => method === 'POST')
    .map(({ body }) => (body as { query: TradeQuery }).query)
/** The one search that an ask makes. */
async function asked(args: object): Promise<TradeQuery> {
  sell()
  const { text } = await open()(args)
  expect(searches(), text).toHaveLength(1)
  return searches()[0]!
}

const DELIRIUM = 'implicit.stat_3879011313'
const RARES = 'explicit.stat_3793155082'
const PAUSES = 'explicit.stat_2323782229'
const tablet = (one: number, uses: number, more: number, amount: number): PretendItem => ({
  id: idOf(one),
  name: '',
  base: 'Delirium Tablet',
  rarity: 'Magic',
  amount,
  lines: [
    ['implicit', DELIRIUM, `Adds a Mirror of Delirium to a Map\n${uses} uses remaining`, uses],
    ['explicit', RARES, `Map has ${more}% increased number of Rare Monsters`, more]
  ]
})

describe('each kind of item, by what the site has of it', () => {
  it.each([
    ['#% increased Pack Size in Map', 'explicit.stat_2017682521'],
    ['Map has #% increased number of Rare Monsters', RARES],
    [
      'Matar monstros raros na área pausa o temporizador do Espelho de Delírio por 1 segundo',
      PAUSES
    ]
  ])('a tablet of Delirium by its uses and by "%s"', async (line, id) => {
    const query = await asked({ piece: 'tablet', mechanic: 'delirium', min_uses: 5, lines: [line] })
    expect(query.stats[0]!.filters.map((one) => one.id)).toEqual([id])
    expect(query.stats[1]).toEqual({
      type: 'and',
      filters: [{ id: DELIRIUM, value: { min: 5 } }]
    })
    // Nobody wears it: what the player has does not matter.
    expect(query.filters).not.toHaveProperty('req_filters')
  })

  it('leads from the words of a player to the line of the site', async () => {
    const { ok, text } = await open()({ mechanic: 'delirium', lines: ['increased Rare Monsters'] })
    expect(ok).toBe(false)
    expect(text).toContain('"Map has #% increased number of Rare Monsters"')
    expect(site.asked).toEqual([])
  })

  it('reads what goes below zero', async () => {
    const line = '-#% maximum Player Resistances'
    const query = await asked({ piece: 'waystone', tier: 15, lines: [{ line, min: 5 }] })
    expect(query.stats[0]!.filters).toEqual([
      { id: 'explicit.stat_3376488707', value: { max: -5 } }
    ])
  })

  it('knows every mechanic by a number of the list of the site', async () => {
    sell()
    const run = open()
    const words = {
      breach: 'Breach',
      ritual: 'Ritual Altars',
      expedition: 'Expedition',
      abyss: 'Abysses',
      irradiated: 'Irradiated',
      overseer: 'Map Boss',
      temple: 'Vaal Beacons',
      delirium: 'Mirror of Delirium'
    }
    for (const [mechanic, word] of Object.entries(words)) {
      await run({ piece: 'tablet', mechanic })
      const [{ id } = { id: '' }] = searches().at(-1)!.stats.at(-1)!.filters
      expect(texts.get(id)).toMatch(new RegExp(`${word}.*# use remaining`))
      clock += 60_000
    }
  })

  it('a waystone by its tier, without a line the player does not want', async () => {
    const query = await asked({
      piece: 'waystone',
      tier: 15,
      without: ['Players are Cursed with Enfeeble']
    })
    expect(query.type).toBe('Waystone (Tier 15)')
    const not = query.stats.at(-1)!
    expect(not.type).toBe('not')
    expect(not.filters.map(({ id }) => texts.get(id))).toEqual(['Players are Cursed with Enfeeble'])
  })

  it.each([['Spark'], ['Centelha']])('a gem by its name, %s', async (base) => {
    const query = await asked({ base, min_gem_level: 19, min_quality: 10, min_rune_sockets: 4 })
    expect(query).toMatchObject({
      type: 'Spark',
      filters: {
        type_filters: { filters: { quality: { min: 10 } } },
        misc_filters: { filters: { gem_level: { min: 19 }, gem_sockets: { min: 4 } } }
      }
    })
    expect(query.filters).not.toHaveProperty('req_filters')
  })

  it.each([
    [{ base: 'Controlled Destruction' }, { type: 'Controlled Destruction' }],
    [{ base: 'Rubi Perdido no Tempo' }, { type: 'Time-Lost Ruby' }],
    [{ base: 'Patuá de Rubi' }, { type: 'Ruby Charm' }],
    [{ base: 'Talisma Primal' }, { type: 'Primal Talisman' }],
    [{ unique: 'Megalomaniac' }, { name: 'Megalomaniac', type: 'Diamond' }],
    [{ base: 'Pedra-guia (Nível 14)' }, { type: 'Waystone (Tier 14)' }]
  ])('%j', async (args, expected) => {
    expect(await asked(args)).toMatchObject(expected)
  })

  it('a timeless jewel by who it serves, and a relic by its own lines', async () => {
    const jewel = await asked({
      base: 'Timeless Jewel',
      lines: ['Glorifying the defilement of # souls in tribute to Kurgal']
    })
    expect(jewel.stats[0]!.filters).toEqual([{ id: 'explicit.stat_3418580811|26' }])
    clock += 60_000
    await open()({ piece: 'relic', lines: ['#% increased Armour'] })
    expect(searches()[1]).toMatchObject({
      stats: [{ type: 'and', filters: [{ id: 'sanctum.stat_1737465970' }] }],
      filters: { type_filters: { filters: { category: { option: 'sanctum.relic' } } } }
    })
  })
})

describe('what comes in piles', () => {
  it.each([
    [{ base: 'Divine Orb' }, 'Divine Orb'],
    [{ base: 'Gema de Habilidade Bruta', min_gem_level: 19 }, 'Uncut Skill Gem (Level 19)']
  ])(
    '%j has the price of today and the exchange, and asks the site nothing',
    async (args, name) => {
      const { ok, text } = await open()(args)
      expect(ok).toBe(true)
      expect(text).toContain(`${name} comes in piles`)
      expect(text).toContain('2.5 divine, or 500 exalted, as read 2 hours ago')
      expect(offerIn(text)).toEqual({
        opens: 'exchange',
        link: 'https://www.pathofexile.com/trade2/exchange/poe2/Pretend%20League'
      })
      expect(site.asked).toEqual([])
    }
  )

  it('gives no number when the app has none', async () => {
    const { text } = await open(false)({ base: 'Catalisador Neural' })
    expect(text).toContain('Neural Catalyst comes in piles')
    expect(text).toContain('no price of today')
    expect(site.asked).toEqual([])
  })
})

describe('names, numbers and money as an AI may write them', () => {
  it.each([
    [{ base: 'spark', min_gem_level: '19' }, { type: 'Spark' }],
    [{ base: 'thawing charm' }, { type: 'Thawing Charm' }],
    [{ unique: 'megalomaniac' }, { name: 'Megalomaniac', type: 'Diamond' }],
    [{ base: 'Waystone Tier 15' }, { type: 'Waystone (Tier 15)' }],
    [{ base: 'T15 waystone' }, { type: 'Waystone (Tier 15)' }],
    [{ base: 'Pedra-guia nível 15' }, { type: 'Waystone (Tier 15)' }],
    [
      { base: 'Precursor Tablet', mechanic: 'delirium' },
      { stats: [{}, { filters: [{ id: DELIRIUM }] }] }
    ],
    // Some AIs fill in all that they leave out.
    [
      { piece: 'waystone', tier: 15, unique: '', for_place: '', min_spirit: 0, max_price: 0 },
      { type: 'Waystone (Tier 15)' }
    ]
  ])('%j', async (args, expected) => {
    expect(await asked(args)).toMatchObject(expected)
  })

  it.each(['divine orb', 'Divine Orbs', 'orbe divino'])('%s comes in piles', async (base) => {
    expect((await open()({ base })).text).toContain('Divine Orb comes in piles')
    expect(site.asked).toEqual([])
  })

  it.each([
    [{ currency: 'exalted' }, { max: 3 }],
    [{ currency: 'Divines' }, { max: 600 }],
    [{ currency: 'orbes divinos' }, { max: 600 }],
    [{ currency: 'caos' }, { max: 30 }],
    [{ currency: 'orb of annulment' }, { max: 3, option: 'annul' }]
  ])('up to three of %j', async (money, price) => {
    sell()
    await open(true, RATES)({ piece: 'waystone', tier: 15, max_price: 3, ...money })
    expect(searches()[0]!.filters.trade_filters!.filters.price).toEqual(price)
  })

  it('says that a coin without a rate leaves out what is priced in others', async () => {
    sell(tablet(1, 8, 30, 1))
    const wanted = { mechanic: 'delirium', max_price: 3, currency: 'divine' }
    expect((await open()(wanted)).text).toContain('only what is priced in it')
    clock += 60_000
    expect((await open(true, RATES)(wanted)).text).not.toContain('only what is priced in it')
  })

  it.each([
    [{ currency: 'gold', max_price: 3 }, '"currency" must be one of: exalted'],
    [{ max_price: -3 }, '"max_price" cannot be -3'],
    [{ min_quality: 5000 }, '"min_quality" cannot be 5000'],
    [{ min_spirit: -5 }, '"min_spirit" cannot be -5'],
    [{ tier: 99 }, '"tier" goes from 1 to 16'],
    [{ lines: [{ line: '#% increased Pack Size in Map', min: 80, max: 20 }] }, 'is above "max"']
  ])('%j makes no sense, and spends no search', async (args, said) => {
    const answer = await open()({ piece: 'waystone', tier: 15, ...args })
    expect(answer.ok).toBe(false)
    expect(answer.text).toContain(said)
    expect(site.asked).toEqual([])
  })
})

/** Each as a friend would write it, and what an AI makes of it. */
describe('what people ask for', () => {
  it.each([
    [
      'me acha um anel com vida e resistência a fogo, tenho 5 divines',
      {
        piece: 'ring',
        lines: [
          { line: '+# to maximum Life', min: 60 },
          { line: '+#% to Fire Resistance', min: 25 }
        ],
        max_price: 5,
        currency: 'divines'
      }
    ],
    [
      'quero uma bota que corra bastante e tenha resistência, até uns 20 exalted',
      {
        piece: 'boots',
        lines: [
          { line: '30% increased Movement Speed' },
          { line: '+#% total Elemental Resistance', min: 50 }
        ],
        max_price: 20,
        currency: 'exalted'
      }
    ],
    [
      'tem um bastão melhor pro meu monge? não quero gastar mais que 50 ex',
      { piece: 'quarterstaff', min_damage_per_second: 300, max_price: 50, currency: 'ex' }
    ],
    ['quero comprar o Megalomaniac', { unique: 'Megalomaniac' }],
    [
      'um amuleto que dê mais 3 nas magias',
      { piece: 'amulet', lines: [{ line: '+# to Level of all Spell Skills', min: 3 }] }
    ],
    [
      'procura uma joia de crítico com velocidade de ataque',
      {
        piece: 'jewel',
        lines: ['#% increased Critical Damage Bonus', '#% increased Attack Speed']
      }
    ],
    [
      'me vê uma tablet de delirium com mais monstro raro',
      {
        piece: 'tablet',
        mechanic: 'delirium',
        lines: [{ line: 'Map has #% increased number of Rare Monsters' }]
      }
    ],
    [
      'waystone 15 que não me deixe amaldiçoado',
      { base: 'Waystone (Tier 15)', without: ['Players are Cursed with Enfeeble'] }
    ],
    ['quero a Centelha nível 19', { base: 'Centelha', min_gem_level: 19 }],
    [
      'peito com bastante vida e uns 30 de espírito',
      {
        piece: 'body armour',
        lines: [{ line: '+# de Vida máxima', min: 100 }],
        min_spirit: 30
      }
    ]
  ])('%s', async (_said, args) => {
    sell()
    const { ok, text } = await open(true, RATES)(args)
    expect(ok, text).toBe(true)
    expect(searches()).toHaveLength(1)
  })
})

describe('what does not go as asked', () => {
  it('does not take a gem of any level for as good as the chosen one', async () => {
    const gem = (one: number, gemLevel: number, amount: number): PretendItem => ({
      id: idOf(one),
      name: '',
      base: 'Spark',
      gemLevel,
      amount,
      lines: []
    })
    sell(gem(1, 20, 20), gem(2, 1, 1))
    const run = open(true, RATES)
    const { text } = await run({ base: 'Spark', max_price: 20, currency: 'divine' })
    clock += 6_000
    const reference = /(item-\d+): Spark\n {2}price 20 /.exec(text)![1]
    const made = await run({ reference }, 'link_to_item')
    expect(offerIn(made.text)?.amount).toBe(20)
    expect(made.text).toContain('cannot compare "the level of the gem"')
  })

  it('of a set too, what the site refuses is left out from then on', async () => {
    sell()
    site.replies.search = { status: 400, body: {} }
    const run = open()
    const charm = { piece: 'charm', min_quality: 5, lines: ['#% increased Duration (Charm)'] }
    const first = await run({ ...charm, for_place: 'Charm 1' })
    expect(first).toMatchObject({ ok: false, text: expect.stringContaining('the kind "charm"') })
    clock += 60_000
    const again = await run({ ...charm, for_place: 'Charm 1' })
    expect(again.text).toContain('Say it in "base"')
    expect(site.asked).toHaveLength(1)
  })

  it.each([
    [{ piece: 'tablet' }, 'for which mechanic'],
    [{ piece: 'waystone' }, 'of which tier'],
    [{ piece: 'relic' }, 'what it should give'],
    [{ base: 'Uncut Skill Gem' }, 'of which level']
  ])('%j is too open: one question, and the site is not asked', async (args, question) => {
    const { text } = await open()(args)
    expect(text).toContain('one thing only')
    expect(text).toContain(question)
    expect(site.asked).toEqual([])
  })

  it('gives the open search of any kind without asking the site', async () => {
    const { text } = await open()({ piece: 'waystone', open_search: true })
    expect(offerIn(text)?.opens).toBe('search')
    expect(site.asked).toEqual([])
  })

  it('a filter the site refuses is told, left out from then on, and not insisted on', async () => {
    sell({ id: idOf(1), name: '', base: 'Spark', gemLevel: 19, lines: [] })
    const { search } = site.replies
    site.replies.search = { status: 400, body: { error: { code: 2, message: 'Invalid query' } } }
    const run = open()
    const wanted = { base: 'Spark', min_gem_level: 19 }
    const first = await run(wanted)
    expect(first.text).toContain('did not take this search, probably for the level of the gem')
    expect(offerIn(first.text)?.opens).toBe('search')
    expect(site.asked).toHaveLength(1)
    site.replies.search = search
    clock += 60_000
    const second = await run(wanted)
    expect(second.text).toContain('did not take the level of the gem')
    expect(second.text).toContain('Spark')
    expect(searches()[1]!.filters.misc_filters!.filters).not.toHaveProperty('gem_level')
  })

  it('does not blame a filter it already saw working', async () => {
    sell({ id: idOf(1), name: '', base: 'Spark', gemLevel: 19, lines: [] })
    const run = open()
    await run({ base: 'Spark', min_gem_level: 18 })
    site.replies.search = { status: 400, body: {} }
    clock += 60_000
    const { text } = await run({ base: 'Spark', min_gem_level: 19 })
    expect(text).toContain('did not answer as expected')
  })

  it('a tablet the site does not take by what it does is looked for by its name', async () => {
    sell()
    site.replies.search = { status: 400, body: {} }
    const run = open()
    await run({ piece: 'tablet', mechanic: 'delirium' })
    clock += 60_000
    await run({ piece: 'tablet', mechanic: 'delirium' })
    expect(searches()[1]!.type).toBe('Delirium Tablet')
  })

  it('says that nothing for sale is not certain while a filter was never seen working', async () => {
    sell()
    const { text } = await open()({ piece: 'relic', lines: ['#% increased Armour'] })
    expect(text).toContain('Nothing like that is for sale')
    expect(text).toContain('never saw the site take the kind "relic"')
  })

  it('stops when the site says to wait', async () => {
    site.replies.search = { status: 429, headers: { 'Retry-After': '600' } }
    const run = open()
    for (const tier of [14, 15]) {
      expect((await run({ piece: 'waystone', tier })).text).toContain('allows no more searches')
    }
    expect(site.asked).toHaveLength(1)
  })

  it('links to the one tablet, and says when it was sold', async () => {
    const all = sell(tablet(1, 8, 30, 1), tablet(2, 9, 40, 2))
    const run = open()
    const { text } = await run({ piece: 'tablet', mechanic: 'delirium' })
    const [first, second] = [...text.matchAll(/item-\d+(?=:)/g)].map(([one]) => one)
    clock += 6_000
    const made = await run({ reference: first }, 'link_to_item')
    expect(offerIn(made.text)).toMatchObject({ opens: 'item', title: 'Delirium Tablet', amount: 1 })
    all.items.pop()
    clock += 6_000
    const sold = await run({ reference: second }, 'link_to_item')
    expect(sold.text).toContain('no longer for sale')
    expect(offerIn(sold.text)).toBeNull()
  })
})
