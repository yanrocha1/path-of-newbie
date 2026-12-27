import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import type { Poe2ItemModValue, Poe2ItemModValues } from '../engine/item-mod-values'
import type { Poe2PieceFacts } from '../engine/piece-judgement'
import { itemSearch } from './item-search'
import { similarSearch } from './similar-search'
import { MOST_LINK_CHARS, tradeLink, type TradeQuery } from './trade-link'
import { namesToAsk } from './trade-stats'

const mod = (
  hash: string,
  text: string,
  value: number,
  worn: number | null,
  gain: { damage?: number; toughness?: number }
): Poe2ItemModValue => ({
  ids: [`explicit.stat_${hash}`, `fractured.stat_${hash}`],
  text,
  affix: 'suffix',
  onlyFromBreach: false,
  value,
  worn,
  damage: gain.damage ?? 0,
  toughness: gain.toughness ?? 0
})

const minions = mod('2162097452', '# to Level of all Minion Skills', 2, 2, { damage: 0.288 })
const chaos = mod('2923486259', '#% to Chaos Resistance', 16, null, { toughness: 0.055 })

const HELMET: Poe2ItemModValues = {
  slot: 'Helmet',
  category: 'armour.helmet',
  grantingBase: null,
  grantedDamage: 0,
  level: 90,
  measured: 'main-skill',
  mainSkill: 'Skeletal Brute Minion',
  keep: {
    resistances: { fire: 24, cold: 0, lightning: 0, chaos: 0 },
    attributes: { str: 0, dex: 0, int: 0 },
    spirit: 0
  },
  wornGain: { damage: 0.288, toughness: 0.4 },
  properties: {
    armour: 0,
    evasion: 0,
    energyShield: 383,
    spirit: null,
    damagePerSecond: null,
    runes: 1
  },
  mods: [
    minions,
    chaos,
    mod('3372524247', '#% to Fire Resistance', 26, 25, { toughness: 0.102 }),
    mod('4015621042', '#% increased Energy Shield', 128, 128, { toughness: 0.12 }),
    mod('2250533757', '#% increased Movement Speed', 20, 15, {})
  ]
}

describe('itemSearch', () => {
  it('keeps what the build needs and asks for more than the worn piece is worth', () => {
    expect(itemSearch(HELMET, { goal: 'both', maxPrice: 700 })).toEqual({
      status: { option: 'securable' },
      stats: [
        {
          type: 'and',
          filters: [{ id: 'pseudo.pseudo_total_fire_resistance', value: { min: 24 } }]
        },
        {
          type: 'count',
          value: { min: 1 },
          filters: [{ id: 'explicit.stat_2250533757', value: { min: 15 } }]
        },
        {
          type: 'count',
          value: { min: 1 },
          filters: [{ id: 'explicit.stat_2162097452', value: { min: 2 } }]
        },
        {
          type: 'weight',
          value: { min: 266 },
          filters: [
            { id: 'explicit.stat_2162097452', value: { weight: 126.545 } },
            { id: 'explicit.stat_2923486259', value: { weight: 3.346 } }
          ]
        }
      ],
      filters: {
        type_filters: {
          filters: { category: { option: 'armour.helmet' }, rarity: { option: 'nonunique' } }
        },
        req_filters: { filters: { lvl: { max: 90 } } },
        equipment_filters: { filters: { es: { min: 383 }, rune_sockets: { min: 1 } } },
        trade_filters: { filters: { price: { max: 700 } } }
      }
    })
  })

  it("does not let defence pay for a unique's own damage", () => {
    const ring = {
      ...HELMET,
      category: 'accessory.ring',
      wornGain: { damage: 0.156, toughness: 0 },
      mods: [
        mod('3091578504', 'Minions have #% increased Attack Speed', 7, null, { damage: 0.04 }),
        chaos
      ]
    }
    const sum = itemSearch(ring, { goal: 'both' }).stats.find((group) => group.type === 'weight')
    expect(sum?.value.min).toBe(130)
    expect(sum?.filters.map(({ id }) => id)).toEqual(['explicit.stat_3091578504'])
  })
})

describe('the link that opens in the browser asks for each mod once', () => {
  const NAMES = ['crafted', 'desecrated', 'explicit', 'fractured']
  const named = (hash: string) => NAMES.map((kind) => `${kind}.stat_${hash}`)
  const inLink = async (query: TradeQuery) => {
    const packed = (await tradeLink(query)).split('/').at(-1)!
    const { stats }: TradeQuery = JSON.parse(
      gunzipSync(Buffer.from(packed, 'base64url')).toString('utf8')
    )
    return stats.map(({ filters }) => filters.map(({ id }) => id))
  }

  it('in the search for others like it', async () => {
    const one = (hash: string, tier: number) => ({
      line: hash,
      value: 50,
      tier,
      tiers: 8,
      likeTier: tier,
      likeTiers: 8,
      ids: named(hash)
    })
    const query = similarSearch({
      unique: false,
      category: 'accessory.ring',
      mods: [one('1', 1), one('2', 5), one('3', 6), one('4', 7)]
    } as unknown as Poe2PieceFacts)
    expect(await inLink(query!)).toEqual([
      ['explicit.stat_1'],
      ['explicit.stat_2', 'explicit.stat_3', 'explicit.stat_4']
    ])
  })

  it('in the search for a better one, also when the mod is felt in play and gives damage', async () => {
    const speed = {
      ...mod('2250533757', '#% increased Movement Speed', 20, 15, { damage: 0.2 }),
      ids: named('2250533757')
    }
    const query = itemSearch({ ...HELMET, mods: [speed] }, { goal: 'both' })
    const minimums = { ...query, stats: query.stats.filter(({ type }) => type === 'count') }
    expect(await inLink(minimums)).toEqual([['explicit.stat_2250533757']])
  })

  it('and by its other names only when it has no other', () => {
    expect(namesToAsk(['crafted.stat_1', 'explicit.stat_2', 'fractured.stat_2'])).toEqual([
      'crafted.stat_1',
      'explicit.stat_2'
    ])
  })
})

describe('tradeLink', () => {
  it('carries the whole search inside the official address, with every limit turned on', async () => {
    const query = itemSearch(HELMET, { goal: 'both', maxPrice: 700 })
    const link = await tradeLink(query, 'Conquerors of Wraeclast')
    const start = 'https://pathofexile2.com/trade/search/poe2/Conquerors%20of%20Wraeclast/'
    expect(link.startsWith(start)).toBe(true)
    expect(link.length).toBeLessThan(MOST_LINK_CHARS)
    const packed = link.slice(start.length)
    expect(packed).toMatch(/^[\w-]+={0,2}$/)
    const { type_filters, req_filters, equipment_filters, trade_filters } = query.filters
    expect(JSON.parse(gunzipSync(Buffer.from(packed, 'base64url')).toString('utf8'))).toEqual({
      ...query,
      filters: {
        type_filters,
        req_filters: { ...req_filters, disabled: false },
        equipment_filters: { ...equipment_filters, disabled: false },
        trade_filters: { ...trade_filters, disabled: false }
      }
    })
  })

  it.each(['', ' ', '.', '..'])(
    'refuses the league "%s", which would leave the search',
    async (league) => {
      await expect(tradeLink(itemSearch(HELMET, { goal: 'both' }), league)).rejects.toThrow()
    }
  )
})
