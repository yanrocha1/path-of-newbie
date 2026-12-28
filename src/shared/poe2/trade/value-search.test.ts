import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { itemInEnglish } from '../../../main/poe2/item-language'
import { UNWORN_ITEMS } from '../copied-item/any-item.test-support'
import { TABLETS } from '../copied-item/tablets.test-support'
import { isPortugueseItem } from '../copied-item/portuguese-item'
import { linesOfItem } from './copied-lines'
import { searchOfItem } from './item-value-search'
import { listedRange, type AboutListed } from './listed-range'
import { readTradeStats } from './trade-stats'
import { toDoWithout, withoutRefused } from './unsure-filters'
import { valueSearch } from './value-search'

const STATS = readTradeStats(
  readFileSync(
    resolve(
      import.meta.dirname,
      '../../../../resources/pob-engine/pob/src/Data/TradeSiteStats.lua'
    ),
    'utf8'
  )
)
const item = (head: string, ...rest: string[]): string =>
  [head, ...rest].join('\n--------\n').replaceAll(' / ', '\n')
const asked = (text: string) => valueSearch(linesOfItem(text)!, STATS)!
const minimums = (text: string): Record<string, number> =>
  Object.fromEntries(
    asked(text).query.stats.flatMap(({ filters }) =>
      filters
        .filter(({ id }) => /^(?:explicit|pseudo)\./.test(id))
        .map(({ id, value }) => [id, (value as { min: number }).min])
    )
  )

describe('the search made of a copied item', () => {
  it.each([
    ['a ring', 'Rings', 'Rare', 'Doom Loop / Sapphire Ring', '+100 to maximum Life'],
    ['a weapon', 'Bows', 'Rare', 'Doom Song / Crude Bow', 'Adds 80 to 120 Fire Damage'],
    ['a plain base', 'Rings', 'Normal', 'Sapphire Ring', '+30% to Cold Resistance (implicit)']
  ])(
    'of %s that is whole goes only by whole ones, and corrupted by corrupted ones',
    (_name, kind, rarity, name, mod) => {
      const corrupted = (...after: string[]) => {
        const damage = kind === 'Bows' ? ['Fire Damage: 80-120 / Attacks per Second: 1.50'] : []
        const head = `Item Class: ${kind} / Rarity: ${rarity} / ${name}`
        return asked(item(head, ...damage, 'Item Level: 75', mod, ...after)).query.filters
          .misc_filters
      }
      expect(corrupted()).toEqual({ filters: { corrupted: { option: 'false' } } })
      expect(corrupted('Corrupted')).toEqual({ filters: { corrupted: { option: 'true' } } })
      expect(corrupted('Mirrored')).toMatchObject({ filters: { mirrored: { option: 'true' } } })
    }
  )

  it('takes for what makes the price only a line that matters, however well another came', () => {
    const boots = (...more: string[]) =>
      item(
        'Item Class: Rings / Rarity: Rare / Pretend Loop / Sapphire Ring',
        'Item Level: 80',
        ['+80(70-99) to maximum Life', '15(12-20)% increased Rarity of Items found', ...more].join(
          ' / '
        )
      )
    const plain = minimums(boots())
    expect(minimums(boots('10(5-10)% increased Light Radius'))).toEqual(plain)
    // The best of a poor kind of life is asked for, and never in the place of the good one.
    const { closer } = asked(boots('+19(10-19) to maximum Mana', '+9(5-9) to Strength'))
    expect(JSON.stringify(closer!.looser.stats)).toContain('stat_3299347043')
    const speed = asked(
      item(
        'Item Class: Boots / Rarity: Rare / Pretend Track / Rough Greaves',
        'Item Level: 80',
        '30% increased Movement Speed / +19(10-19) to maximum Life'
      )
    )
    expect(JSON.stringify(speed.closer!.looser.stats)).toContain('stat_2250533757')
  })

  it('of a weapon goes by its damage per second, its level and what it has beside the damage', () => {
    const { query, byBase } = asked(
      item(
        'Item Class: Bows / Rarity: Rare / Pretend Song / Crude Bow',
        'Physical Damage: 100-140 (augmented) / Fire Damage: 20-40 (augmented) / Critical Hit Chance: 5.00% / Attacks per Second: 1.50 (augmented)',
        'Requires: Level 60, 100 Dex',
        'Item Level: 75',
        '120% increased Physical Damage / Adds 20 to 40 Fire Damage / +4 to Level of all Projectile Skills / +10 to Strength'
      )
    )
    expect(byBase).toBe(false)
    expect(query).not.toHaveProperty('type')
    expect(query.filters).toMatchObject({
      type_filters: { filters: { category: { option: 'weapon.bow' } } },
      equipment_filters: { filters: { pdps: { min: 194 } } },
      req_filters: { filters: { lvl: { max: 62 } } }
    })
    expect(query.stats).toHaveLength(1)
    expect(query.stats[0]).toMatchObject({ type: 'count', value: { min: 1 } })
    expect(new Set(query.stats[0]!.filters.map((one) => JSON.stringify(one.value)))).toEqual(
      new Set(['{"min":4}'])
    )
  })

  it('of a weapon with mixed damage goes by all of it', () => {
    const { query } = asked(
      item(
        'Item Class: Bows / Rarity: Rare / Pretend Song / Crude Bow',
        'Physical Damage: 100-140 / Fire Damage: 80-120 (augmented) / Attacks per Second: 1.50',
        'Item Level: 75',
        'Adds 80 to 120 Fire Damage'
      )
    )
    expect(query.filters.equipment_filters).toEqual({ filters: { dps: { min: 329 } } })
  })

  it('of a ring adds up the resistances, and every one of the best must be there', () => {
    const ring = item(
      'Item Class: Rings / Rarity: Rare / Doom Loop / Sapphire Ring',
      'Requires: Level 40',
      'Item Level: 75',
      '+30% to Cold Resistance (implicit)',
      '+100 to maximum Life / +30% to Fire Resistance / +20% to Lightning Resistance / 30% increased Rarity of Items found / +100 to maximum Mana / +5 to Strength'
    )
    const { query } = asked(ring)
    expect(query).not.toHaveProperty('type')
    expect(query.filters.type_filters).toMatchObject({
      filters: { category: { option: 'accessory.ring' } }
    })
    expect(query.stats.map(({ filters }) => filters.length)).toEqual([1, 1, 1])
    const least = minimums(ring)
    expect(least['pseudo.pseudo_total_elemental_resistance']).toBe(68)
    expect(Object.values(least).toSorted((a, b) => a - b)).toEqual([25, 68, 85])
  })

  it('lets one of the last two be missing, and never one of the best two', () => {
    const { stats } = asked(
      item(
        'Item Class: Amulets / Rarity: Rare / Pretend Charm / Stellar Amulet',
        'Item Level: 79',
        '+2 to Level of all Projectile Skills / +74 to maximum Life / +36 to Spirit / 14% increased Rarity of Items found'
      )
    ).query
    expect(stats).toMatchObject([
      { value: { min: 1 }, filters: [{ value: { min: 2 } }] },
      // The site has two names for spirit; in a group of its own it still counts as one mod.
      { value: { min: 1 }, filters: [{ value: { min: 30 } }, { value: { min: 30 } }] },
      { value: { min: 1 }, filters: [{ value: { min: 62 } }, { value: { min: 11 } }] }
    ])
  })

  it('asks for each line by one name, or a crafted one would count twice', () => {
    expect(STATS.get('# to maximum life')).toEqual(['explicit.stat_3299347043'])
    const twice = '{ ["id"] = "crafted.stat_1", ["text"] = "Only Crafted" }'
    expect(readTradeStats(twice).get('only crafted')).toEqual(['crafted.stat_1'])
  })

  it('of armour goes by the defences it shows, not by the mods that made them', () => {
    const robe = (mods: string) =>
      asked(
        item(
          'Item Class: Body Armours / Rarity: Rare / Pretend Shell / Vile Robe',
          'Energy Shield: 480 (augmented)',
          'Item Level: 80',
          mods
        )
      )
    const made = robe(
      '92% increased Energy Shield / +68 to maximum Energy Shield / +92 to maximum Life'
    )
    expect(made.query.filters.equipment_filters).toEqual({ filters: { es: { min: 489 } } })
    expect(made.query.stats).toHaveLength(1)
    const only = robe('92% increased Energy Shield')
    expect(only).toMatchObject({ byBase: false, query: { stats: [] } })
    expect(robe('+92 to maximum Life').query.filters).not.toHaveProperty('equipment_filters')
  })

  it('adds up two lines of the same mod, however each was made', () => {
    const { stats } = asked(
      item(
        'Item Class: Rings / Rarity: Rare / Doom Loop / Sapphire Ring',
        'Item Level: 75',
        '+30% to Cold Resistance (implicit)',
        '+60 to maximum Life (fractured) / +20 to maximum Life (crafted) / +20 to maximum Life (desecrated) / +15% to Cold Resistance'
      )
    ).query
    expect(stats).toEqual([
      {
        type: 'count',
        value: { min: 1 },
        filters: [{ id: 'explicit.stat_3299347043', value: { min: 85 } }]
      },
      {
        type: 'count',
        value: { min: 1 },
        filters: [{ id: 'pseudo.pseudo_total_elemental_resistance', value: { min: 38 } }]
      }
    ])
  })

  it('takes the maximum of a resistance for the rarer mod it is', () => {
    const least = minimums(
      item(
        'Item Class: Shields / Rarity: Rare / Pretend Wall / Sapphire Ring',
        'Item Level: 80',
        '+2% to maximum Fire Resistance / +20% to Chaos Resistance'
      )
    )
    expect(least).not.toHaveProperty(['pseudo.pseudo_total_elemental_resistance'])
    expect(Object.values(least).toSorted((a, b) => a - b)).toEqual([2, 17])
  })

  it('leaves out what a rune, an enchantment and the corruption wrote, and reads the detailed copy', () => {
    const least = minimums(
      item(
        'Item Class: Amulets / Rarity: Rare / Pretend Charm / Stellar Amulet',
        'Item Level: 79',
        '+90 to maximum Mana (rune) / +10 to Spirit (enchant)',
        '{ Implicit Modifier — Attribute } / +7(5-7) to all Attributes (implicit)',
        '{ Fractured Prefix Modifier "Pretend" (Tier: 1) } / +2 to Level of all Projectile Skills (fractured) / { Suffix Modifier "of Pretend" (Tier: 3) } / +20(17-20)% to Chaos Resistance',
        'Corrupted'
      )
    )
    // At the best of its range, it is asked for whole.
    expect(new Set(Object.values(least))).toEqual(new Set([2, 20]))
  })

  it('never asks for a least of nothing, which anything would answer', () => {
    const weak = item(
      'Item Class: Bows / Rarity: Rare / Pretend Song / Crude Bow',
      'Physical Damage: 1-1 / Attacks per Second: 0.10',
      'Item Level: 1',
      '5% increased Physical Damage'
    )
    expect(asked(weak).query.filters.equipment_filters).toEqual({ filters: { pdps: { min: 1 } } })
    const least = minimums(
      item(
        'Item Class: Quivers / Rarity: Rare / Pretend Case / Broadhead Quiver',
        'Item Level: 80',
        'You count as on Low Life while at 0.05% of maximum Mana or below'
      )
    )
    expect(Object.values(least)).toEqual([0.04])
  })

  it('says when a mod has no name to be asked by, for the item may be worth more', () => {
    const ring = (mods: string) =>
      asked(
        item('Item Class: Rings / Rarity: Rare / Doom Loop / Sapphire Ring', 'Item Level: 9', mods)
      ).blind
    expect(ring('+100 to maximum Life / Corrupted')).toBe(false)
    expect(ring('+100 to maximum Life / +50 de Pretexto')).toBe(true)
    expect(ring('+100 to maximum Life / 25% reduced Attribute Requirements')).toBe(false)
    expect(ring('Corrupted')).toBe(true)
    expect(ring('')).toBe(true)
  })

  it.each([
    'Item Class: Rings / Rarity: Rare / Secret Name',
    'Item Class: Rings / Rarity: Rare / Secret Name / {"x": 1}',
    'Item Class: Rings / Rarity: Rare',
    'Item Class: Rings / Rarity: Magic / Glowing Pretext of Nothing'
  ])('is not made of a damaged item, nor by its name: %s', (head) => {
    expect(linesOfItem(item(head, '+100 to maximum Life'))).toBeNull()
  })

  it('of a plain item goes by its base and by what its item level may become', () => {
    const plain = (level: number) =>
      asked(item('Item Class: Rings / Rarity: Normal / Sapphire Ring', `Item Level: ${level}`))
    expect(plain(80)).toMatchObject({
      byBase: true,
      query: {
        type: 'Sapphire Ring',
        stats: [],
        filters: {
          type_filters: {
            filters: { rarity: { option: 'normal' }, ilvl: { min: 79 } }
          }
        }
      }
    })
    expect(plain(84).query.filters?.type_filters).toMatchObject({ filters: { ilvl: { min: 82 } } })
  })

  it('never carries the name of the item, nor what the person wrote on it', () => {
    const text = item(
      'Item Class: Rings / Rarity: Rare / Secret Name / Sapphire Ring',
      'Item Level: 75',
      '+100 to maximum Life',
      'Note: ~b/o 5 divine secret'
    )
    expect(JSON.stringify(asked(text))).not.toMatch(/secret/i)
  })
})

describe('the range of what is asked', () => {
  const RATES: Record<string, number> = { exalted: 1, divine: 200, chaos: 10 }
  const listed = (...asks: [number, string][]) =>
    asks.map(([amount, currency]) => ({ amount, currency, instant: true }))
  const range = (...asks: (number | [number, string, boolean?])[]) =>
    listedRange(
      asks.map((one) => {
        const [amount, currency, instant = true] =
          typeof one === 'number' ? ([one, 'exalted'] as const) : one
        return { amount, currency, instant }
      }),
      (currency) => RATES[currency] ?? null
    )
  it('goes to the fourth, or to the third when the fourth is out of line', () => {
    expect(range(1.1, 0.7, 1, 0.9, 50)).toMatchObject({ low: 0.7, high: 1.1 })
    expect(range(0.7, 0.8, 0.9, 40, 50)).toMatchObject({ low: 0.7, high: 0.9 })
  })
  it('is in the largest currency that gives one, the same at both ends', () => {
    expect(range(150, 180, [1.2, 'divine'], [30, 'chaos'])).toMatchObject({
      low: 0.75,
      high: 1.5,
      currency: 'divine'
    })
    expect(range(5, 8, 9, 9)).toMatchObject({ currency: 'exalted' })
  })
  it('is only of what is bought at once, however few', () => {
    const slow = [0.1, 'exalted', false] as [number, string, boolean]
    expect(range(slow, 2, 2, 2)).toMatchObject({ low: 2 })
    expect(range(slow, slow, 2)).toMatchObject({ low: 2, trust: 'low', why: 'few-sellers' })
    expect(range(slow, slow, slow)).toBeNull()
  })
  it('begins where a few people ask nearly the same, and not at one far below', () => {
    expect(range(0.01, 5, 6, 7)).toMatchObject({ low: 5, high: 7 })
    expect(range(0.01, 1, 5, 5.5, 6, 7)).toMatchObject({ low: 5, high: 7 })
    // Nobody is near anybody, so it says what it saw and not more.
    expect(range(1, 5, 20)).toMatchObject({ low: 1, trust: 'low', why: 'spread' })
  })
  const NOW = Date.parse('2030-01-10T00:00:00Z')
  type Seller = readonly [amount: number, seller: string, days?: number, currency?: string]
  const of = (about: AboutListed, ...ads: Seller[]) =>
    listedRange(
      ads.map(([amount, seller, days = 0, currency = 'exalted']) => ({
        amount,
        seller,
        currency,
        instant: true,
        listedAt: NOW - days * 86_400_000
      })),
      (currency) => RATES[currency] ?? null,
      { now: NOW, total: 60, ...about }
    )
  const MANY = [
    [10, 'a'],
    [10, 'b'],
    [11, 'c'],
    [12, 'd'],
    [12, 'e']
  ] as const
  it('counts each person once, by the cheapest they ask', () => {
    expect(of({}, [10, 'a'], [1, 'b'], [1, 'b'], [1, 'b'], [11, 'c'])).toMatchObject({
      low: 10,
      sellers: 3
    })
  })
  it('is trusted only when many people ask nearly the same', () => {
    const hundreds = { total: 200 }
    expect(of(hundreds, ...MANY)).toMatchObject({
      trust: 'high',
      why: 'many-near',
      sale: { quick: 10, patient: 12 }
    })
    expect(of({ total: 99 }, ...MANY)).toMatchObject({ trust: 'medium', why: 'few-alike' })
    expect(of(hundreds, ...MANY, [13, 'f'])).toMatchObject({ trust: 'medium', why: 'some-spread' })
    expect(of({}, ...MANY.slice(0, 4))).toMatchObject({ trust: 'medium', why: 'few-sellers' })
    const two = of({}, ...MANY.slice(0, 2))
    expect(two).toMatchObject({ trust: 'low', why: 'few-sellers' })
    expect(two).not.toHaveProperty('sale')
  })
  it('sells soon from where the price begins, never below, and for more when the others ask far more', () => {
    expect(of({}, ...MANY)?.sale).toEqual({ quick: 10, patient: 12 })
    const middle = { quick: Math.sqrt(10 * 12), patient: 12 }
    expect(of({}, ...MANY, [30, 'f'])?.sale).toEqual(middle)
    expect(of({ isUnique: true }, ...MANY)?.sale).toEqual(middle)
  })
  it('of a rare worth a divine or more is never trusted wholly, however many ask the same', () => {
    const dear = MANY.map(([amount, seller]) => [amount, seller, 0, 'divine'] as const)
    expect(of({ isOwn: true, total: 9000 }, ...dear)).toMatchObject({
      trust: 'medium',
      why: 'dear-rare'
    })
    expect(of({ isOwn: false, total: 9000 }, ...dear)).toMatchObject({ trust: 'high' })
  })
  it.each([
    ['unknown-mod', { isBlind: true }, MANY],
    ['odd-coin', {}, [...MANY.slice(0, 3).map(([n, s]) => [n, s, 0, 'alch'] as const), ...MANY]],
    ['old-ads', {}, MANY.map(([amount, seller]) => [amount, seller, 3] as const)],
    ['few-alike', { isOwn: true, total: 9 }, MANY]
  ] as const)('is not trusted, and gives no price to list it for: %s', (why, about, ads) => {
    const said = of(about, ...ads)
    expect(said).toMatchObject({ trust: 'low', why })
    expect(said).not.toHaveProperty('sale')
  })
  it('knows when tens like it cost next to nothing', () => {
    const cheap = MANY.map(([, seller]) => [1, seller] as const)
    expect(of({}, ...cheap)).toMatchObject({ glut: true })
    expect(of({}, ...MANY)).not.toHaveProperty('glut')
  })
  it('has the same in the other two coins, from the largest', () => {
    expect(range([2, 'divine'], 500, 500, 500)).toMatchObject({
      low: 2,
      high: 2.5,
      also: [
        { low: 40, high: 50, currency: 'chaos' },
        { low: 400, high: 500, currency: 'exalted' }
      ]
    })
    expect(range(5, 5, 5, 5)?.also?.map(({ currency }) => currency)).toEqual(['divine', 'chaos'])
  })
  it('below one divine is in what most of the compared ads ask, unless only the other gives one', () => {
    expect(range([3, 'chaos'], [4, 'chaos'], [4, 'chaos'], 45)).toMatchObject({
      low: 3,
      high: 4.5,
      currency: 'chaos'
    })
    expect(range(30, 40, 40, [4, 'chaos'])).toMatchObject({ low: 30, currency: 'exalted' })
    // As many of each.
    expect(range(30, 40, [4, 'chaos'], [4, 'chaos'])).toMatchObject({ currency: 'exalted' })
    // Most ask in chaos, and still it is not one.
    expect(range([0.5, 'chaos'], [0.6, 'chaos'], [0.7, 'chaos'])).toMatchObject({
      low: 5,
      high: 7,
      currency: 'exalted'
    })
    // Not worth one in any.
    expect(range(0.3, 0.3, 0.4)).toMatchObject({ low: 0.3, currency: 'exalted' })
    // Close to one divine is not one.
    expect(range([19, 'chaos'], [19, 'chaos'], [19.9, 'chaos'])).toMatchObject({
      currency: 'chaos'
    })
    expect(range([19, 'chaos'], [19, 'chaos'], [20, 'chaos'])).toMatchObject({ currency: 'divine' })
    // What is not compared does not count.
    const slow = [4, 'chaos', false] as [number, string, boolean]
    expect(range(slow, slow, slow, slow, 40, 40, 40)).toMatchObject({ currency: 'exalted' })
  })
  it('is not sure when one of the cheapest asks for what nobody can convert', () => {
    expect(range([1, 'pretend'], 5, 5, 5, 5)).toMatchObject({ low: 5, why: 'no-rate' })
    expect(range(5, 5, 5, 5, [1, 'pretend'])).toMatchObject({ trust: 'medium' })
  })
  it('without the rates of the day is in the currency most ask for', () => {
    const none = (currency: string) => (currency === 'exalted' ? 1 : null)
    const divines = listed([9, 'divine'], [10, 'divine'], [900, 'exalted'], [10, 'divine'])
    const said = listedRange(divines, none)
    expect(said).toMatchObject({ low: 9, high: 10, currency: 'divine', trust: 'low' })
    expect(said).not.toHaveProperty('also')
    // With as many of each there is no telling.
    expect(listedRange(listed([9, 'chaos'], [9, 'exalted']), none)).toMatchObject({
      currency: 'exalted'
    })
  })
  it('of worse ones only says from how much up, and no price goes below them', () => {
    const like = [{ keys: ['life'], value: 100, worth: 3, topFrom: 95 }]
    const query = asked(
      item('Item Class: Rings / Rarity: Rare / Doom Loop / Sapphire Ring', '+9 to maximum Life')
    ).query
    const said = (...ads: (readonly [amount: number, life: number])[]) =>
      listedRange(
        ads.map(([amount, life], at) => ({
          amount,
          currency: 'exalted',
          instant: true,
          seller: String(at),
          gives: { life }
        })),
        (currency) => RATES[currency] ?? null,
        { total: 60, like, query }
      )
    const WORSE = [
      [1, 80],
      [1, 81],
      [1, 82],
      [1, 83]
    ] as const
    expect(said(...WORSE)).toMatchObject({ low: 1, high: 1, atLeast: true, why: 'only-worse' })
    // Tens of worse ones for nothing do not make a better one worth nothing.
    expect(said(...WORSE, ...WORSE)).not.toHaveProperty('glut')
    expect(said(...WORSE, [900, 100])).toMatchObject({ low: 1, atLeast: true })
    expect(said(...WORSE, [5, 100], [5, 100], [6, 97])).toMatchObject({ low: 5, high: 6 })
    // Two that do not agree are no more of a price than one alone.
    expect(said(...WORSE, [90, 100], [900, 100])).toMatchObject({ low: 1, high: 1, atLeast: true })
    const lifted = said([8, 80], [8, 80], [5, 100], [5, 100], [6, 100])
    expect(lifted?.low).toBe(8)
    expect(lifted?.sale?.quick ?? 8).toBeGreaterThanOrEqual(8)
  })
  it('of worse ones far from each other never promises what only the dearest asks', () => {
    const like = [{ keys: ['life'], value: 100, worth: 3 }]
    const { query } = asked(
      item('Item Class: Rings / Rarity: Rare / Doom Loop / Sapphire Ring', '+9 to maximum Life')
    )
    const from = (rates: Record<string, number>, ...ads: [number, string, number][]) =>
      listedRange(
        ads.map(([amount, currency, life], at) => ({
          amount,
          currency,
          instant: true,
          seller: String(at),
          gives: { life }
        })),
        (currency) => rates[currency] ?? null,
        { total: 60, like, query }
      )
    expect(from(RATES, [2, 'exalted', 50], [50, 'exalted', 50])).toMatchObject({
      low: 3,
      high: 3,
      atLeast: true
    })
    // Without the rates of the day, one alone in another coin is still one alone.
    const worse = Array.from({ length: 9 }, (): [number, string, number] => [9, 'exalted', 50])
    expect(from({}, ...worse, [10, 'divine', 100])).toMatchObject({
      low: 9,
      currency: 'exalted',
      atLeast: true
    })
  })
  it('is never made of a number that is no price', () => {
    expect(range([Number.MAX_VALUE, 'divine'])).toBeNull()
  })
  it('is none without a price', () => {
    expect(range([1, 'pretend'])).toBeNull()
  })
})

describe('the search of a tablet and of a waystone', () => {
  const searched = async (said: string) =>
    searchOfItem(isPortugueseItem(said) ? (await itemInEnglish(said)).text : said, {
      stats: async () => STATS,
      uniques: async () => new Map()
    })
  /** The site's own name of "Adds Abysses to a Map", with how many uses are left. */
  const ABYSS = 'implicit.stat_2369421690'
  const abyss = (uses: number) => ({
    type: 'and',
    filters: [{ id: ABYSS, value: { min: uses } }]
  })

  it.each([
    ['normal', 'normal', 10],
    ['magic', 'magic', 10],
    ['rare', 'nonunique', 10],
    ['corrupted', 'nonunique', 1]
  ] as const)(
    'of a %s one goes by what it does and its uses, in both languages',
    async (kind, rarity, uses) => {
      const [en, pt] = await Promise.all([searched(TABLETS[kind].en), searched(TABLETS[kind].pt)])
      expect(en?.query.type).toBe('Abyss Tablet')
      // The site knows only names in English.
      expect(pt?.query).not.toHaveProperty('type')
      for (const one of [en, pt]) {
        expect(one?.query.stats).toContainEqual(abyss(uses))
        expect(one?.query.filters).toMatchObject({
          type_filters: { filters: { rarity: { option: rarity } } },
          misc_filters: { filters: { corrupted: { option: String(kind === 'corrupted') } } }
        })
      }
    }
  )

  it('asks for what a magic one gives, also for the gold the site names in another way', async () => {
    const found = await searched(TABLETS.magic.en)
    expect(found?.blind).toBe(false)
    expect(found?.query.stats).toHaveLength(3)
  })

  it('of a unique one goes by its name, and never by a name the site does not know', async () => {
    expect((await searched(TABLETS.unique.en))?.query).toMatchObject({
      name: 'Invented Oath',
      type: 'Abyss Tablet',
      stats: [abyss(10)]
    })
    expect(await searched(TABLETS.unique.pt)).toBeNull()
  })

  it.each([
    ['not identified', TABLETS.unidentified.en],
    [
      'that says neither its base nor what it does',
      'Item Class: Tablet\nRarity: Magic\nStrange Tablet of Wonder\n--------\nItem Level: 70'
    ]
  ])('has none for one %s', async (_which, said) => {
    expect(await searched(said)).toBeNull()
  })

  it('goes on by the base when the site refuses the rest, and stops without a base', async () => {
    const [en, pt] = await Promise.all([searched(TABLETS.magic.en), searched(TABLETS.magic.pt)])
    const refused = new Set(toDoWithout(en!.query))
    expect([...refused]).toContain(ABYSS)
    expect(withoutRefused(en!, refused)).toMatchObject({
      blind: true,
      query: { type: 'Abyss Tablet' }
    })
    expect(withoutRefused(pt!, refused)).toBeNull()
  })

  it('of a waystone goes by its tier and by what the map gives, never by what makes it harder', async () => {
    const [en, pt] = await Promise.all([
      searched(UNWORN_ITEMS.waystone.en),
      searched(UNWORN_ITEMS.waystone.pt)
    ])
    for (const one of [en, pt]) {
      expect(one?.query.type).toBe('Waystone (Tier 15)')
    }
    // One of its lines in Portuguese has no sure English.
    expect([en?.blind, pt?.blind]).toEqual([false, true])
    expect(en?.query.stats).toEqual([
      {
        type: 'count',
        value: { min: 1 },
        filters: [{ id: 'explicit.stat_2390685262', value: { min: 21 } }]
      }
    ])
    expect(pt?.query.stats).toEqual([])
  })
})
