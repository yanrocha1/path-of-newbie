import {
  fitsGroup,
  isIn,
  isOn,
  list,
  madeSo,
  NotKnown,
  record,
  siteRate,
  type Piece,
  type PretendAd
} from './pretend-piece.test-support'

const MOST_COUNTED = 10_000

const RARITY: Readonly<Record<string, (rarity: string) => boolean>> = {
  any: () => true,
  nonunique: (rarity) => rarity !== 'Unique',
  uniquefoil: () => false
}
const isOption = (raw: unknown, is: boolean): boolean => {
  const { option } = record(raw)
  return option === undefined || option === 'any' || String(option) === String(is)
}
type Fits = (ad: PretendAd, asked: unknown) => boolean
const numbered =
  (name: string): Fits =>
  ({ piece }, asked) =>
    isIn(piece.numbers[name], asked)
const hasMade =
  (kind: string): Fits =>
  ({ piece }, asked) =>
    isOption(asked, madeSo(piece, kind) > 0)
const never: Fits = (_, asked) => isOption(asked, false)
const always: Fits = () => true
const numbers = (...names: readonly string[]): Record<string, Fits> =>
  Object.fromEntries(names.map((name) => [name, numbered(name)]))

/** `now` only counts for how long an ad is up. */
const filtersAt = (now: number): Readonly<Record<string, Readonly<Record<string, Fits>>>> => ({
  type_filters: {
    category: ({ piece }, asked) => {
      const { option } = record(asked)
      return (
        option === undefined ||
        option === 'any' ||
        piece.category === option ||
        piece.category.startsWith(`${String(option)}.`)
      )
    },
    rarity: ({ piece }, asked) => {
      const option = String(record(asked).option ?? 'any')
      return RARITY[option]?.(piece.rarity) ?? piece.rarity.toLowerCase() === option
    },
    ilvl: ({ piece }, asked) => isIn(piece.itemLevel, asked),
    quality: ({ piece }, asked) => isIn(piece.quality, asked)
  },
  req_filters: {
    lvl: ({ piece }, asked) => isIn(piece.level, asked)
  },
  equipment_filters: {
    ...numbers('ar', 'ev', 'es', 'dps', 'pdps', 'edps', 'aps', 'crit', 'block', 'spirit'),
    rune_sockets: ({ piece }, asked) => isIn(piece.sockets, asked)
  },
  map_filters: numbers(
    'map_packsize',
    'map_magic_monsters',
    'map_iir',
    'map_rare_monsters',
    'map_revives',
    'map_bonus'
  ),
  misc_filters: {
    corrupted: ({ piece }, asked) => isOption(asked, piece.corrupted),
    fractured_item: hasMade('fractured'),
    crafted: hasMade('crafted'),
    desecrated: hasMade('desecrated'),
    identified: (_, asked) => isOption(asked, true),
    mirrored: never,
    sanctified: ({ piece }, asked) => isOption(asked, piece.sanctified === true),
    twice_corrupted: never
  },
  trade_filters: {
    // Whoever sells is looked at after the order.
    collapse: always,
    sale_type: (_, asked) => ['any', 'priced', undefined].includes(record(asked).option as string),
    price: ({ amount, currency }, asked) => {
      const { option } = record(asked)
      if (option === undefined) {
        return isIn(amount * siteRate(currency), asked)
      }
      return option === currency && isIn(amount, asked)
    },
    indexed: ({ listedAt }, asked) => {
      const { option } = record(asked)
      const days = { '1day': 1, '3days': 3, '1week': 7, '2weeks': 14, '1month': 30, '2months': 60 }[
        String(option)
      ]
      if (days === undefined && option !== undefined && option !== 'any') {
        throw new NotKnown(`indexed ${String(option)}`)
      }
      return days === undefined || now - listedAt <= days * 86_400_000
    }
  }
})

const STATUS: Readonly<Record<string, (ad: PretendAd) => boolean>> = {
  any: () => true,
  available: () => true,
  online: () => true,
  onlineleague: () => true,
  securable: ({ instant }) => instant
}

const inExalted = ({ amount, currency }: PretendAd): number => amount * siteRate(currency)

/** The ads a search brings, in order, and how many the site would say there are. */
export function searchMarket(
  ads: readonly PretendAd[],
  rawQuery: unknown,
  price: 'asc' | 'desc',
  now: number
): { readonly found: readonly PretendAd[]; readonly total: number } {
  const query = record(rawQuery)
  const status = STATUS[String(record(query.status).option ?? 'any')]
  if (!status) {
    throw new NotKnown(`status ${String(record(query.status).option)}`)
  }
  const known = filtersAt(now)
  const groups = Object.entries(record(query.filters)).filter(([, group]) => isOn(group))
  const asked = groups.flatMap(([group, raw]) =>
    Object.entries(record(record(raw).filters)).map(([name, one]) => {
      const fits = known[group]?.[name]
      if (!fits) {
        throw new NotKnown(`filter ${group}.${name}`)
      }
      return (ad: PretendAd) => fits(ad, one)
    })
  )
  const stats = list(query.stats).filter(isOn)
  // So that an id nobody knows is told even when no ad gets there.
  const nobody: Piece = {
    category: '',
    base: '',
    rarity: '',
    itemLevel: 0,
    level: 0,
    sockets: 0,
    quality: 0,
    corrupted: false,
    lines: [],
    numbers: {}
  }
  stats.forEach((group) => fitsGroup(nobody, group))
  const fit = ads.filter(
    (ad) =>
      status(ad) &&
      (query.type === undefined || ad.piece.base === query.type) &&
      (query.name === undefined || ad.piece.name === query.name) &&
      asked.every((fits) => fits(ad)) &&
      stats.every((group) => fitsGroup(ad.piece, group))
  )
  const sorted = fit.toSorted((one, other) =>
    price === 'asc' ? inExalted(one) - inExalted(other) : inExalted(other) - inExalted(one)
  )
  const { trade_filters: trade } = record(query.filters)
  const isOneEach = record(record(record(trade).filters).collapse).option !== undefined
  const sellers = new Set<string>()
  const found = sorted.filter(({ seller }) => {
    const isNew = !sellers.has(seller)
    sellers.add(seller)
    return isNew || !isOneEach
  })
  const total = found.reduce((sum, { standsFor }) => sum + standsFor, 0)
  return { found, total: Math.min(MOST_COUNTED, total) }
}
