import type { TradeQuery } from '../../../shared/poe2/trade'
import {
  limitHeaders,
  type PretendAsk,
  type Reply
} from '../trade-value/pretend-trade-site.test-support'

/** The lines the pretend items have, by the site's own numbers and words. */
export const STATS_FILE = [
  ['explicit.stat_3299347043', '# to maximum Life'],
  ['fractured.stat_3299347043', '# to maximum Life'],
  ['explicit.stat_3372524247', '#% to Fire Resistance'],
  ['explicit.stat_4220027924', '#% to Cold Resistance'],
  ['implicit.stat_1671376347', '#% to Lightning Resistance'],
  ['explicit.stat_1671376347', '#% to Lightning Resistance'],
  ['explicit.stat_3032590688', 'Adds # to # Physical Damage to Attacks'],
  ['explicit.stat_2250533757', '#% increased Movement Speed'],
  ['explicit.stat_1050105434', '# to maximum Mana'],
  ['explicit.stat_3917489142', '#% increased Rarity of Items found'],
  ['explicit.stat_2144192055', '# to Evasion Rating'],
  ['explicit.stat_53045048', '# to Evasion Rating (Local)'],
  ['explicit.stat_9999999991', 'You have no Shadow'],
  ['pseudo.pseudo_total_elemental_resistance', '+#% total Elemental Resistance']
]
  .map(([id, text]) => `["id"] = "${id}",\n["text"] = "${text}",`)
  .join('\n')

export type PretendLine = readonly [
  list: 'implicit' | 'explicit' | 'fractured',
  id: string,
  text: string,
  value: number | null
]
export type PretendItem = {
  readonly id: string
  readonly name?: string
  readonly base?: string
  readonly rarity?: string
  readonly itemLevel?: number
  readonly quality?: number
  readonly sockets?: number
  readonly corrupted?: boolean
  readonly level?: number
  /** As the site calls its kind. */
  readonly category?: string
  readonly gemLevel?: number
  /** What a waystone shows above its lines, by the site's filter and by the words of the ad. */
  readonly header?: Readonly<Record<string, readonly [label: string, value: number]>>
  readonly seller?: string
  readonly lines: readonly PretendLine[]
  readonly amount?: number
  readonly currency?: string
  readonly instant?: boolean
  /** The site stops finding it by one of its numbers, as when it reads the line in another way. */
  readonly unfoundBy?: string
}

/** Each sells one, unless it is said that they are of the same. */
const sellerOf = ({ id, seller }: PretendItem): string =>
  seller ?? `SecretSeller${id.slice(-3)}#1234`

export const idOf = (one: number): string => String(one).padStart(64, 'a')
export const life = (value: number): PretendLine => [
  'explicit',
  'explicit.stat_3299347043',
  `+${value} to maximum Life`,
  value
]
export const fire = (value: number): PretendLine => [
  'explicit',
  'explicit.stat_3372524247',
  `+${value}% to [Resistances|Fire Resistance]`,
  value
]
export const cold = (value: number): PretendLine => [
  'explicit',
  'explicit.stat_4220027924',
  `+${value}% to [Resistances|Cold Resistance]`,
  value
]
export const adds = (least: number, most: number): PretendLine => [
  'explicit',
  'explicit.stat_3032590688',
  `Adds ${least} to ${most} [Physical|Physical] Damage to [Attack|Attacks]`,
  (least + most) / 2
]

const LISTS = ['implicit', 'explicit', 'fractured'] as const

/** As the site writes an ad: lines as text, with the numbers of the site apart and in the same order.
 *  `asObjects` is the other way, each line bringing its own. */
export function adOf(item: PretendItem, asObjects = false): object {
  const of = (list: PretendLine[0]) => item.lines.filter(([from]) => from === list)
  const lists = Object.fromEntries(
    LISTS.filter((list) => of(list).length > 0).map((list) => [
      `${list}Mods`,
      of(list).map(([, id, text]) =>
        asObjects ? { description: text, domain: list, hash: `stat.${id}`, mods: [] } : text
      )
    ])
  )
  return {
    id: item.id,
    listing: {
      method: 'psapi',
      indexed: '2030-01-01T09:00:00Z',
      stash: { name: 'Secret Stash', x: 1, y: 2 },
      account: { name: sellerOf(item), online: {}, lastCharacterName: 'SecretCharacter' },
      ...(item.instant === false
        ? { whisper: '@SecretCharacter hi' }
        : { fee: 900, hideout_token: 'secret-token' }),
      price: { type: '~b/o', amount: item.amount ?? 5, currency: item.currency ?? 'divine' }
    },
    item: {
      realm: 'poe2',
      icon: 'https://example.invalid/x.png',
      name: item.name ?? 'Doom Loop',
      typeLine: item.base ?? 'Sapphire Ring',
      baseType: item.base ?? 'Sapphire Ring',
      rarity: item.rarity ?? 'Rare',
      ilvl: item.itemLevel ?? 75,
      identified: true,
      ...(item.corrupted && { corrupted: true }),
      note: '~b/o 5 divine',
      properties: [
        { name: '[Ring]', values: [], displayMode: 0 },
        ...(item.quality
          ? [{ name: '[Quality]', values: [[`+${item.quality}%`, 1]], displayMode: 0, type: 6 }]
          : []),
        ...Object.values(item.header ?? {}).map(([name, value]) => ({
          name,
          values: [[`+${value}%`, 1]],
          displayMode: 0
        }))
      ],
      requirements: [
        { name: 'Level', values: [[String(item.level ?? 52), 0]], displayMode: 0 },
        { name: '[Intelligence|Int]', values: [['40', 0]], displayMode: 1 }
      ],
      ...(item.sockets
        ? { sockets: Array.from({ length: item.sockets }, () => ({ group: 0, type: 'rune' })) }
        : {}),
      ...lists,
      ...(!asObjects && {
        extended: {
          mods: {
            explicit: of('explicit').map(([, id, , value]) => ({
              name: 'Pretend',
              tier: 'P1',
              level: 60,
              magnitudes: [
                { hash: id, min: String((value ?? 0) - 5), max: String((value ?? 0) + 5) }
              ]
            }))
          },
          hashes: Object.fromEntries(
            LISTS.map((list) => [list, of(list).map(([, id], at) => [id, [at]])])
          )
        }
      })
    }
  }
}

type Range = {
  readonly min?: number
  readonly max?: number
  readonly option?: string
  readonly input?: string
}
const isIn = (value: number | undefined | null, range: Range | undefined): boolean =>
  range === undefined ||
  (typeof value === 'number' &&
    value >= (range.min ?? -Infinity) &&
    value <= (range.max ?? Infinity))

/** Whether the site would find the item by that search: the same rules, for what the app asks. */
function answersTo(item: PretendItem, query: TradeQuery): boolean {
  const filters = (group: keyof TradeQuery['filters']): Record<string, Range | undefined> =>
    (query.filters[group]?.filters ?? {}) as Record<string, Range | undefined>
  const types = filters('type_filters')
  const { price, account } = filters('trade_filters')
  const { corrupted: isCorrupted, gem_level: gemLevel } = filters('misc_filters')
  const corrupted = isCorrupted?.option
  const { str, dex, int } = filters('req_filters')
  const rarity = (item.rarity ?? 'Rare').toLowerCase()
  const hasLine = ({ id, value }: { id: string; value?: Range }): boolean =>
    item.unfoundBy !== id &&
    item.lines.some(([, own, , number]) => own === id && (!value || isIn(number, value)))
  return (
    // Seen on the real site: told the most a ring may ask of an attribute, it finds no ring at all.
    !((str || dex || int) && (item.base ?? 'Sapphire Ring').endsWith('Ring')) &&
    (query.type === undefined || query.type === (item.base ?? 'Sapphire Ring')) &&
    (query.name === undefined || query.name === item.name) &&
    (query.status.option === 'available' || item.instant !== false) &&
    (types.rarity?.option === undefined ||
      types.rarity.option === rarity ||
      (types.rarity.option === 'nonunique' && rarity !== 'unique')) &&
    (account === undefined || account.input === sellerOf(item)) &&
    (corrupted === undefined || corrupted === String(item.corrupted === true)) &&
    (types.category?.option === undefined ||
      item.category === undefined ||
      types.category.option === item.category) &&
    isIn(item.gemLevel, gemLevel) &&
    Object.entries(filters('map_filters')).every(([name, range]) =>
      isIn(item.header?.[name]?.[1], range)
    ) &&
    isIn(item.itemLevel ?? 75, types.ilvl) &&
    isIn(item.quality, types.quality) &&
    isIn(item.sockets, filters('equipment_filters').rune_sockets) &&
    (price?.option === undefined
      ? // In exalted, a divine being worth 200 here.
        isIn((item.amount ?? 5) * 200, price)
      : price.option === (item.currency ?? 'divine') && isIn(item.amount ?? 5, price)) &&
    query.stats.every((group) =>
      group.type === 'and'
        ? group.filters.every(hasLine)
        : group.type === 'not'
          ? !group.filters.some(hasLine)
          : group.type === 'count' && group.filters.filter(hasLine).length >= group.value.min
    )
  )
}

/** A whole pretend market: it finds by the search it is given, as the site does. */
export function market(items: PretendItem[], asObjects = false) {
  const opens = (query: TradeQuery): PretendItem[] =>
    items
      .filter((item) => answersTo(item, query))
      .toSorted((a, b) => (a.amount ?? 5) - (b.amount ?? 5))
  return {
    items,
    opens,
    search: ({ body }: PretendAsk): Reply => {
      const { query, sort } = body as { query: TradeQuery; sort: { price: string } }
      const found = sort.price === 'desc' ? opens(query).toReversed() : opens(query)
      return {
        headers: limitHeaders('search', '1:10:0,1:60:0,1:300:0'),
        body: {
          id: 'PretendSearch',
          complexity: 5,
          total: found.length,
          result: found.slice(0, 100).map(({ id }) => id)
        }
      }
    },
    fetch: ({ path }: PretendAsk): Reply => ({
      headers: limitHeaders('fetch', '1:4:0', '12:4:60'),
      body: {
        result: path
          .split('/fetch/')[1]!
          .split('?')[0]!
          .split(',')
          .map((id) => {
            const item = items.find((one) => one.id === id)
            return item ? adOf(item, asObjects) : null
          })
      }
    })
  }
}
