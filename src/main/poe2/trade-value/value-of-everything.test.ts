import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { headOfItem, isPortugueseItem, saleOf } from '../../../shared/poe2/copied-item'
import { UNWORN_ITEMS } from '../../../shared/poe2/copied-item/any-item.test-support'
import {
  inEnglish,
  inPortuguese,
  item
} from '../../../shared/poe2/copied-item/game-text.test-support'
import { TABLETS } from '../../../shared/poe2/copied-item/tablets.test-support'
import {
  isSearched,
  readTradeStats,
  type CopiedWorth,
  type TradeQuery
} from '../../../shared/poe2/trade'
import { firstCard } from '../copied-item/first-card'
import { itemInEnglish } from '../item-language'
import { ad, found, openPretendSite, read } from './pretend-trade-site.test-support'
import { NO_LIMITS } from './trade-limits'
import { createTradeSite } from './trade-site'
import { createTradeValueDesk } from './trade-value-desk'

const STATS = readTradeStats(
  readFileSync(
    join(import.meta.dirname, '../../../../resources/pob-engine/pob/src/Data/TradeSiteStats.lua'),
    'utf8'
  )
)
let site: Awaited<ReturnType<typeof openPretendSite>>
let desk: ReturnType<typeof createTradeValueDesk>
beforeEach(async () => {
  site = await openPretendSite()
  site.replies.search = found(6, 60)
  site.replies.fetch = read(...[4, 4, 4, 5, 5, 5].map((amount) => ad(amount, 'exalted')))
  let clock = Date.parse('2030-01-01T12:00:00Z')
  desk = createTradeValueDesk({
    stats: async () => STATS,
    uniques: async () => new Map(),
    site: createTradeSite(site.address),
    league: 'Pretend League',
    inExalted: (coin) => ({ exalted: 1, vaal: 2, chaos: 10, divine: 200 })[coin] ?? null,
    hasOldRates: () => false,
    remember: async () => NO_LIMITS,
    save: async () => {},
    now: () => clock,
    wait: async (ms) => {
      clock += ms
    }
  })
})
afterEach(() => site.close())

const never = new AbortController().signal
const isSearch = (body: unknown): body is { query: TradeQuery } =>
  typeof body === 'object' && body !== null && 'query' in body
const searches = (): TradeQuery[] =>
  site.asked.flatMap(({ body }) => (isSearch(body) ? [body.query] : []))
async function copy(said: string) {
  const { text, missed, isUnnamed } = isPortugueseItem(said)
    ? await itemInEnglish(said)
    : { text: said }
  const told: CopiedWorth[] = []
  await desk.of(text, never, (worth) => told.push(worth), missed)
  return { worth: told.at(-1), isAsked: isSearched(text, headOfItem(text), isUnnamed) }
}

type State = 'normal' | 'magic' | 'rare' | 'unique' | 'unidentified' | 'corrupted'
const ABOVE = {
  en: ['Pack Size: +42% (augmented)', 'Waystone Drop Chance: +110% (augmented)'],
  pt: [
    'Tamanho de Grupos de Monstros: +42% (augmented)',
    'Chance de obtenção de Pedra-guia: +110% (augmented)'
  ]
}
const HARD = {
  en: ['Players are Cursed with Enfeeble'],
  pt: ['Jogadores são amaldiçoados com Enfraquecimento']
}
function waystone(language: 'en' | 'pt', state: State, tier: number): string {
  const isEn = language === 'en'
  const base = isEn ? `Waystone (Tier ${tier})` : `Pedra-guia (Nível ${tier})`
  const isRare = state === 'rare' || state === 'corrupted' || state === 'unidentified'
  const rarity = isRare ? 'Rare' : `${state[0]!.toUpperCase()}${state.slice(1)}`
  const inPt = { Rare: 'Raro', Magic: 'Mágico', Normal: 'Normal', Unique: 'Único' }[rarity]!
  const magic = isEn ? `Pretend ${base} of Tests` : `${base} Inventada dos Testes`
  const names =
    state === 'magic'
      ? [magic]
      : state === 'rare' || state === 'corrupted' || state === 'unique'
        ? ['Pretend Route', base]
        : [base]
  const hasMods = state !== 'normal' && state !== 'unidentified'
  return item(
    isEn ? inEnglish('Waystones', rarity, ...names) : inPortuguese('Pedras-guia', inPt, ...names),
    [
      isEn ? `Waystone Tier: ${tier}` : `Nível da Pedra-guia: ${tier}`,
      ...(hasMods ? ABOVE[language] : [])
    ],
    [isEn ? 'Item Level: 80' : 'Nível do Item: 80'],
    ...(hasMods ? [HARD[language]] : []),
    ...(state === 'unidentified' ? [[isEn ? 'Unidentified' : 'Sem Identificação']] : []),
    ...(state === 'corrupted' ? [[isEn ? 'Corrupted' : 'Corrompido']] : [])
  )
}

describe('a waystone', () => {
  const states = ['normal', 'magic', 'rare', 'corrupted', 'unidentified'] as const
  it.each(
    (['en', 'pt'] as const).flatMap((language) =>
      states.flatMap((state) => [1, 11, 16].map((tier) => [language, state, tier] as const))
    )
  )('in %s, %s, of tier %i has a value of its own tier, by one search', async (...of) => {
    const [, state, tier] = of
    const { worth, isAsked } = await copy(waystone(...of))
    expect(isAsked).toBe(true)
    expect(worth).toMatchObject(
      state === 'unidentified'
        ? { is: 'range', atLeast: true, ofBase: true, trust: 'low' }
        : { is: 'range', low: 4, high: 5, trust: 'medium' }
    )
    const [query, ...more] = searches()
    expect(more).toEqual([])
    expect(query).toMatchObject({
      status: { option: 'securable' },
      type: `Waystone (Tier ${tier})`,
      stats: [],
      filters: {
        misc_filters: {
          filters: {
            corrupted: { option: String(state === 'corrupted') },
            ...(state === 'unidentified' && { identified: { option: 'false' } })
          }
        }
      }
    })
    expect(query!.filters.map_filters?.filters).toEqual(
      state === 'normal' || state === 'unidentified'
        ? undefined
        : { map_packsize: { min: 40 }, map_bonus: { min: 105 } }
    )
  })

  it('not identified and asked for in Vaal Orbs counts them by the rate of the day', async () => {
    site.replies.fetch = read(...[2, 2, 2, 2.5].map((amount) => ad(amount, 'vaal')))
    const { worth } = await copy(waystone('en', 'unidentified', 15))
    expect(worth).toMatchObject({
      is: 'range',
      currency: 'exalted',
      low: 5,
      atLeast: true
    })
  })

  it('unique is looked for by its name', async () => {
    const { worth } = await copy(waystone('en', 'unique', 15))
    expect(worth).toMatchObject({ is: 'range' })
    expect(searches()).toMatchObject([{ name: 'Pretend Route', type: 'Waystone (Tier 15)' }])
  })

  it('with nothing like it for sale shows the price of its base, by the press, and says so', async () => {
    site.replies.search = ({ body }) =>
      isSearch(body) && body.query.filters.map_filters ? found(0) : found(6, 60)
    const text = waystone('en', 'rare', 15)
    const { worth: none } = await copy(text)
    expect(none).toMatchObject({ is: 'none', canCheck: true })
    // Once more by itself, for its strongest number alone, and never for the base alone.
    expect(searches()).toHaveLength(2)
    expect(searches()[1]!.filters.map_filters?.filters).toEqual({ map_packsize: { min: 35 } })
    if (none?.is !== 'none') {
      throw new Error('it found one')
    }
    const base = await desk.closer(text, none, never)
    expect(base).toMatchObject({
      is: 'range',
      ofBase: true,
      atLeast: true,
      trust: 'low',
      why: 'without-one',
      checked: { change: 'base' }
    })
    expect(base).not.toHaveProperty('sale')
    expect(searches()[2]).toMatchObject({ type: 'Waystone (Tier 15)', stats: [] })
    expect(searches()[2]!.filters).not.toHaveProperty('map_filters')
    // Another of that tier with nothing like it: its base was just seen, so it is not asked for again.
    const { worth: other } = await copy(text.replace('+42%', '+77%'))
    expect(other).toMatchObject({ is: 'range', ofBase: true })
    expect(searches()).toHaveLength(5)
  })
})

describe('a tablet', () => {
  it.each(
    Object.entries(TABLETS).flatMap(([state, { en, pt }]) => [
      [state, 'en', en],
      [state, 'pt', pt]
    ])
  )(
    '%s in %s is looked for by what it does and by the uses it has left',
    async (state, language, said) => {
      const { worth, isAsked } = await copy(said)
      // The name of an invented unique has no English.
      if (state === 'unique' && said === TABLETS.unique.pt) {
        expect(isAsked).toBe(false)
        return
      }
      expect(isAsked).toBe(true)
      // The app has no English for what a tablet adds to a map, so cheap ones say nothing of it.
      const isUnread = language === 'pt' && !['normal', 'unidentified'].includes(state)
      expect(worth).toMatchObject({ is: isUnread ? 'unsure' : 'range' })
      const [query, ...more] = searches()
      expect(more).toEqual([])
      expect(query!.stats.at(-1)).toEqual({
        type: 'and',
        filters: [
          { id: 'implicit.stat_2369421690', value: { min: state === 'corrupted' ? 1 : 10 } }
        ]
      })
      expect(query!.filters.misc_filters!.filters.identified).toEqual(
        state === 'unidentified' ? { option: 'false' } : undefined
      )
    }
  )

  const tablet = (...lines: string[]): string =>
    item(
      inEnglish('Tablet', 'Rare', 'Pretend Chart', 'Abyss Tablet'),
      ['Item Level: 80'],
      ['Adds Abysses to a Map (implicit)', '10 uses remaining (implicit)'],
      lines
    )
  const GOLD = '30% increased Gold found in Map'

  it('is asked for all that it gives, for what sells it may be any of them', async () => {
    await copy(tablet(GOLD, '20% increased Quantity of Items found in Map'))
    const asked = searches()[0]!.stats.flatMap(({ filters }) => filters.map(({ id }) => id))
    for (const shape of [
      '#% increased quantity of items found in map',
      '#% increased gold found in map'
    ]) {
      expect(asked).toContain(STATS.get(shape)![0])
    }
  })
})

describe('the rest that nobody wears', () => {
  const { relic, logbook, fragment, breachstone, supportGem, uncutGem, unknown } = UNWORN_ITEMS
  const level = (min: number) => ({
    filters: { misc_filters: { filters: { area_level: { min } } } }
  })
  const trial = (language: 'en' | 'pt'): string =>
    language === 'en'
      ? item(
          inEnglish('Trial Coins', 'Currency', 'Djinn Barya'),
          ['Area Level: 75'],
          ['Item Level: 75']
        )
      : item(inPortuguese('Ultimato Inscrito', 'Moeda', 'Ultimato Inscrito'), ['Nível do Item: 75'])
  const plain = (itemClass: string, name: string): string =>
    item(inEnglish(itemClass, 'Normal', name), ['Item Level: 80'])

  it.each<[string, string, object]>([
    [
      'relic',
      relic.en,
      { type: 'Urn Relic', stats: [{ filters: [{ id: expect.stringMatching(/^sanctum\./) }] }] }
    ],
    [
      'relic in Portuguese',
      relic.pt,
      { filters: { type_filters: { filters: { category: { option: 'sanctum.relic' } } } } }
    ],
    ['way into a trial', trial('en'), { type: 'Djinn Barya', ...level(75) }],
    ['wombgift', plain('Wombgifts', 'Lavish Wombgift'), { type: 'Lavish Wombgift' }],
    [
      'key',
      plain('Vault Keys', "Pretend's Reliquary Key: Of Tests"),
      { type: "Pretend's Reliquary Key: Of Tests" }
    ],
    ['support gem', supportGem.pt, { type: 'Controlled Destruction' }],
    ['kind the app never saw', unknown.en, { type: 'Pretend Gadget' }]
  ])('a %s is looked for once and has an answer', async (what, said, query) => {
    const { worth, isAsked } = await copy(said)
    expect(isAsked).toBe(true)
    // One of its lines has no English, and those found for little do not have it.
    expect(worth).toMatchObject({ is: what === 'relic in Portuguese' ? 'unsure' : 'range' })
    expect(searches()).toMatchObject([{ status: { option: 'securable' }, ...query }])
  })

  it('a pile the file has no price for is sold in the exchange: said so, and never searched', async () => {
    const catalyst = item(inEnglish('Stackable Currency', 'Currency', 'Pretend Catalyst'), [
      'Stack Size: 7/20'
    ])
    for (const text of [
      catalyst,
      fragment.en,
      breachstone.en,
      uncutGem.pt,
      logbook.en,
      logbook.pt
    ]) {
      expect(await copy(text)).toEqual({ worth: { is: 'exchange' }, isAsked: false })
    }
    expect(site.asked).toEqual([])
  })

  it('a name the site does not know is said so, and is not asked again', async () => {
    site.replies.search = { status: 400, body: { error: { code: 2, message: 'Unknown item' } } }
    for (const _time of [1, 2]) {
      expect((await copy(unknown.en)).worth).toEqual({ is: 'unasked' })
    }
    expect(searches()).toHaveLength(1)
  })

  it('what nobody can buy, a coin and a name without known English are never asked for', async () => {
    const bound = `${unknown.en}\r\n--------\r\nAccount Bound`
    const coin = item(inEnglish('Stackable Currency', 'Currency', 'Divine Orb'), [
      'Stack Size: 1/10'
    ])
    for (const text of [UNWORN_ITEMS.quest.en, bound, coin, unknown.pt]) {
      expect((await copy(text)).isAsked).toBe(false)
    }
  })
})

describe('a flask and a charm', () => {
  it.each([
    [
      item(
        inEnglish('Life Flasks', 'Magic', 'Pretend Ultimate Life Flask of Tests'),
        [
          'Recovers 920 Life over 3 Seconds',
          'Consumes 10 of 75 Charges on use',
          'Currently has 75 Charges'
        ],
        ['Requires: Level 60'],
        ['Item Level: 80'],
        ['25% increased Charges gained'],
        [
          'Right click to drink. Can only hold charges while in belt. Refill at Wells or by killing monsters.'
        ]
      ),
      'Ultimate Life Flask'
    ],
    [
      item(
        inPortuguese('Patuás', 'Normal', 'Patuá de Rubi'),
        ['Dura 4 Segundos', 'Consome 40 de 40 Cargas ao usar', '40 Carga(s) no Momento'],
        ['Requer: Nível 5'],
        ['Nível do Item: 80']
      ),
      'Ruby Charm'
    ]
  ])('has a value by its base', async (said, type) => {
    const { worth } = await copy(said)
    expect(worth).toMatchObject({ is: 'range' })
    expect(searches()).toMatchObject([{ type }])
  })
})

describe('every class of the game', () => {
  const card = (text: string) =>
    firstCard(
      {
        asksWorth: () => true,
        priceOfStack: () => (headOfItem(text)?.kind ? null : { is: 'unknown' })
      },
      { alone: text, english: { text, missed: [] }, said: headOfItem(text)!, isFromGame: true }
    )
  const plain = (itemClass: string, name: string): string =>
    item(inEnglish(itemClass, 'Normal', name), ['Item Level: 80'])

  it.each([
    'Rings',
    'Amulets',
    'Belts',
    'Body Armours',
    'Helmets',
    'Gloves',
    'Boots',
    'Shields',
    'Tower Shields',
    'Targes',
    'Crest Shields',
    'Bucklers',
    'Foci',
    'Quivers',
    'Wands',
    'Staves',
    'Quarterstaves',
    'Sceptres',
    'One Hand Maces',
    'Two Hand Maces',
    'Talismans',
    'One Hand Axes',
    'Two Hand Axes',
    'One Hand Swords',
    'Two Hand Swords',
    'Bows',
    'Traps',
    'Crossbows',
    'Spears',
    'Flails',
    'Claws',
    'Daggers',
    'Fishing Rods',
    'Jewels',
    'Charms',
    'Life Flasks',
    'Mana Flasks',
    'Support Gems',
    'Memories',
    'Inscribed Ultimatum',
    'Trial Coins',
    'Pinnacle Keys',
    'Vault Keys',
    'Wombgifts',
    'Relics',
    'Sanctified Relics',
    'Small Relics',
    'Medium Relics',
    'Large Relics',
    'Pieces',
    'Divination Cards',
    'Leaguestones',
    'Shards',
    'Shard Hearts',
    'Incursion Items',
    'Incubators',
    'Delve Socketable Currency',
    'Delve Stackable Socketable Currency',
    'Atlas Upgrade Items',
    'Contracts',
    'Blueprints',
    'Heist Gear',
    'Heist Tools',
    'Heist Cloaks',
    'Heist Brooches',
    'Heist Targets',
    'Archnemesis Mods',
    'Sentinels',
    'Some Class Of Tomorrow'
  ])('%s is looked for when the file has no price for it', async (itemClass) => {
    const text = plain(itemClass, 'Pretend Thing')
    expect(card(text).asksWorth).toBe(true)
    expect((await copy(text)).worth).toMatchObject({ is: 'range' })
    expect(searches()).toHaveLength(1)
  })

  it.each([
    'Currency',
    'Stackable Currency',
    'Augment',
    'Uncut Skill Gems',
    'Uncut Support Gems',
    'Uncut Spirit Gems',
    'Omen',
    'Map Fragments',
    'Misc Map Items',
    'Breachstones',
    'Expedition Logbook',
    'Expedition Logbooks'
  ])('%s is said to be of the exchange when the file has no price for it', (itemClass) => {
    const { asksWorth, worth } = card(plain(itemClass, 'Pretend Thing'))
    expect([asksWorth, worth]).toEqual([undefined, { is: 'exchange' }])
  })

  it.each([
    'Quest Items',
    'Instance Local Items',
    'Hidden Items',
    'Hideout Doodads',
    'Microtransactions',
    'Pantheon Souls'
  ])('%s is said to be not for sale', (itemClass) => {
    const { about, asksWorth, worth } = card(plain(itemClass, 'Pretend Thing'))
    expect([about?.bound, asksWorth, worth]).toEqual([true, undefined, undefined])
  })

  it('a name of the campaign stays hidden on the card that looks for its value', () => {
    const { about, asksWorth, head } = card(plain('Vault Keys', "Count Geonor's Pretend Key"))
    expect([about?.hidden, asksWorth, head.name]).toEqual([true, true, null])
  })
})

describe('what was left out of the search', () => {
  const adWith = (amount: number, ...explicitMods: string[]): object => ({
    ...ad(amount, 'exalted'),
    item: { name: 'Pretend', typeLine: 'Pretend Tablet', explicitMods }
  })
  const tablet = (...lines: string[]): string =>
    item(
      inEnglish('Tablet', 'Rare', 'Pretend Chart', 'Abyss Tablet'),
      ['Item Level: 80'],
      ['Adds Abysses to a Map (implicit)', '10 uses remaining (implicit)'],
      lines
    )
  const ASKED = [
    '20% increased Quantity of Items found in Map',
    '12% increased Pack Size in Map'
  ] as const
  const ALL = [
    ...ASKED,
    '40% increased Rarity of Items found in Map',
    '30% increased Quantity of Waystones found in Map'
  ] as const
  const cheap = (many: number, ...lines: string[]): object[] =>
    Array.from({ length: many }, () => adWith(0.1, ...lines))
  async function isOnlyLeast(said: string, of: object): Promise<void> {
    const { worth } = await copy(said)
    expect(worth).toMatchObject({ is: 'range', low: 0.1, atLeast: true, trust: 'low', ...of })
    expect(worth).not.toHaveProperty('sale')
    expect(worth).not.toHaveProperty('glut')
    expect(saleOf({ worth: worth! })).toBe('may-sell')
  }

  /** All of its lines find nothing, and the strongest alone finds these. */
  const onlyByTheStrongest: typeof site.replies.search = ({ body }) =>
    isSearch(body) && body.query.stats.length > 2 ? found(0) : found(10, 60)

  it('of a tablet is still compared: those with less of it are worse', async () => {
    site.replies.search = onlyByTheStrongest
    site.replies.fetch = read(...cheap(10, ...ASKED))
    await isOnlyLeast(tablet(...ALL), { why: 'only-worse' })
    expect(searches().map(({ stats }) => stats.length)).toEqual([5, 2])
  })

  it('of a tablet makes the price of those that have it', async () => {
    site.replies.search = onlyByTheStrongest
    site.replies.fetch = read(
      ...cheap(5, ...ASKED),
      ...[10, 10, 10, 10, 10].map((amount) => adWith(amount, ...ALL))
    )
    const { worth } = await copy(tablet(...ALL))
    expect(worth).toMatchObject({ is: 'range', low: 10 })
  })

  it('of a tablet counts when nothing is known of the line', async () => {
    site.replies.fetch = read(...cheap(10, ASKED[0]))
    const { worth } = await copy(tablet(ASKED[0], 'Map contains 2 Invented Things'))
    expect(worth).toMatchObject({
      is: 'unsure',
      lacks: [{ is: 'line', text: 'Map contains 2 Invented Things' }]
    })
    expect(saleOf({ worth: worth! })).toBe('unknown')
  })

  it('of a relic not identified, in Portuguese, is all but its category', async () => {
    site.replies.fetch = read(...cheap(10))
    await isOnlyLeast(
      item(
        inPortuguese('Relíquias', 'Mágico', 'Relíquia Urna'),
        ['Nível do Item: 60'],
        ['Sem Identificação']
      ),
      { ofBase: true }
    )
  })

  it('of a unique of a class the app never saw is all but its name', async () => {
    site.replies.fetch = read(...cheap(10))
    await isOnlyLeast(
      item(
        inEnglish('Some Class Of Tomorrow', 'Unique', 'Pretend Wonder', 'Pretend Gadget'),
        ['Item Level: 80'],
        ['+80 to maximum Life']
      ),
      { ofBase: true }
    )
  })

  it('never is the level of a wombgift', async () => {
    await copy(item(inEnglish('Wombgifts', 'Normal', 'Lavish Wombgift'), ['Item Level: 82']))
    expect(searches()).toMatchObject([
      { filters: { type_filters: { filters: { ilvl: { min: 82 } } } } }
    ])
  })

  it('never is that it was corrupted twice', async () => {
    await copy(
      item(
        inEnglish('Vault Keys', 'Normal', 'Pretend Key'),
        ['Item Level: 80'],
        ['Twice Corrupted']
      )
    )
    expect(searches()).toMatchObject([
      { filters: { misc_filters: { filters: { corrupted: { option: 'true' } } } } }
    ])
  })
})

describe('what is bound to the account', () => {
  const cardOf = (text: string) =>
    firstCard(
      {
        asksWorth: () => true,
        priceOfStack: () => ({
          is: 'price',
          amount: 2,
          currency: 'exalted',
          uncertain: false,
          at: 0,
          league: 'Pretend League'
        })
      },
      { alone: text, english: { text, missed: [] }, said: headOfItem(text)!, isFromGame: true }
    )

  it('has no search when it is worn, and is said to be not for sale', async () => {
    const ring = item(
      inEnglish('Rings', 'Rare', 'Pretend Loop', 'Sapphire Ring'),
      ['Item Level: 75'],
      ['+90 to maximum Life'],
      ['Account Bound']
    )
    expect(cardOf(ring)).toMatchObject({ worth: { is: 'bound' } })
    expect(cardOf(ring).asksWorth).toBeUndefined()
    expect((await copy(ring)).worth).toEqual({ is: 'bound' })
    expect(site.asked).toEqual([])
  })

  it('has no price when it comes in piles, though the file has one', () => {
    const pile = item(
      inEnglish('Stackable Currency', 'Currency', 'Pretend Catalyst'),
      ['Stack Size: 7/20'],
      ['Account Bound']
    )
    const { about, price, asksWorth } = cardOf(pile)
    expect([about?.bound, price, asksWorth]).toEqual([true, undefined, undefined])
  })
})
