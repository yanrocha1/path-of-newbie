import { headerNumbers, onlyHeader, type HeaderName } from '../trade/waystone-header'
import { withoutHiddenCharacters } from '../hidden-characters'

const KINDS = {
  implicitMods: 'implicit',
  explicitMods: 'explicit',
  fracturedMods: 'fractured',
  craftedMods: 'crafted',
  desecratedMods: 'desecrated',
  enchantMods: 'enchant',
  runeMods: 'rune'
} as const
/** How the site calls an explicit line made in another way. */
const MADE = ['fractured', 'crafted', 'desecrated'] as const
export type AdLineKind = (typeof KINDS)[keyof typeof KINDS]
export const isMade = (kind: string): boolean => MADE.some((one) => one === kind)

export type AdLine = {
  readonly text: string
  readonly kind: AdLineKind
  /** The site's number for this line, as the ad brings it. */
  readonly stat: string | null
  /** How far its value may go from one copy to another, when the ad says it. */
  readonly spread: number | null
}

/** One item for sale. */
export type TradeAd = {
  readonly id: string
  /** The account that sells it. Only for the search that opens this one item: never shown, told to the
   *  AI nor kept on the disk. */
  readonly seller: string | null
  /** Only what is rare or unique has one of its own. */
  readonly name: string | null
  readonly base: string
  readonly rarity: 'normal' | 'magic' | 'rare' | 'unique'
  readonly itemLevel: number | null
  readonly quality: number | null
  readonly runeSockets: number
  readonly corrupted: boolean
  readonly requires: Readonly<Partial<Record<Requirement, number>>>
  /** Defences, damage and what else the item shows above its lines, as in "Armour: 120". */
  readonly shows: readonly string[]
  readonly lines: readonly AdLine[]
  /** The numbers of the item itself, by the names the site's filters have. */
  readonly totals: Readonly<Partial<Record<AdTotal, number>>>
  readonly amount: number
  /** The site's own short name, as "exalted" or "alch". */
  readonly currency: string
  /** Bought at once, without meeting who sells. */
  readonly instant: boolean
  /** In ms. */
  readonly listedAt: number | null
}

/** What the item shows above its lines, for when the site does not count it apart. */
const TOTALS = {
  ar: 'Armour',
  ev: 'Evasion',
  es: 'Energy Shield',
  block: 'Block',
  spirit: 'Spirit',
  dps: null,
  pdps: null,
  gem_level: 'Level'
} as const
export type AdTotal = keyof typeof TOTALS | HeaderName

const REQUIREMENTS = { lev: 'level', str: 'str', dex: 'dex', int: 'int' } as const
type Requirement = (typeof REQUIREMENTS)[keyof typeof REQUIREMENTS]
const RARITIES = ['normal', 'magic', 'rare', 'unique'] as const

const MOST_LINES = 30
const MOST_SHOWN = 16
const LONGEST = 300
const LONGEST_NAME = 80
const CURRENCY = /^[\w-]{1,40}$/
const SELLER = /^\S(?:.{0,78}\S)?$/
/** A line's own is "stat.explicit.stat_1"; in the list apart, "explicit.stat_1". */
const STAT = /^(?:stat\.)?(?:([a-z]+)\.)?(\w{1,80}(?:\|\d{1,6})?)$/

type Raw = Record<string, unknown>
const record = (raw: unknown): Raw => (typeof raw === 'object' && raw !== null ? (raw as Raw) : {})
const list = (raw: unknown): readonly unknown[] => (Array.isArray(raw) ? raw : [])

/** The site writes some words as "[Resistances|Fire Resistance]": the last part is the one shown. */
const words = (raw: unknown, longest = LONGEST): string =>
  typeof raw === 'string'
    ? withoutHiddenCharacters(raw.replace(/\[(?:[^[\]|]*\|)?([^[\]|]*)\]/g, '$1'))
        .replace(/[<>]/g, '')
        .trim()
        .slice(0, longest)
    : ''

const numberIn = (raw: unknown): number | null => {
  const said = Number.parseFloat(String(raw ?? '').replace(/^[^\d-]+/, ''))
  return Number.isFinite(said) ? said : null
}

function spreadOf(mods: readonly unknown[], stat: string | null): number | null {
  const spreads = mods
    .flatMap((mod) => list(record(mod).magnitudes))
    .map(record)
    .filter(({ hash }) => hash === undefined || hash === stat)
    .map(({ min, max }) => Math.abs((numberIn(max) ?? Number.NaN) - (numberIn(min) ?? Number.NaN)))
    .filter(Number.isFinite)
  return spreads.length > 0 ? spreads.reduce((sum, one) => sum + one, 0) : null
}

/** A line comes as text, with the site's numbers apart in `extended` and in the same order, or as an
 *  object that brings its own. */
function linesOf(item: Raw): readonly AdLine[] {
  const extended = record(item.extended)
  return Object.entries(KINDS)
    .flatMap(([field, kind]) => {
      const all = list(item[field])
      const hashes = list(record(extended.hashes)[kind]).map((one) =>
        Array.isArray(one) ? one[0] : one
      )
      return all.flatMap((raw, at): readonly AdLine[] => {
        const own = record(raw)
        const text = words(typeof raw === 'string' ? raw : own.description)
        const flags = record(own.flags)
        // Only as many numbers as lines say which is of which.
        const hash = own.hash ?? (hashes.length === all.length ? hashes[at] : null)
        const [, said, named] = (typeof hash === 'string' && STAT.exec(hash)) || []
        const made = MADE.find((one) => flags[one] === true || one === said) ?? kind
        const stat = named === undefined ? null : `${said ?? made}.${named}`
        const mods = own.mods === undefined ? list(record(extended.mods)[kind]) : list(own.mods)
        return text ? [{ text, kind: made, stat, spread: spreadOf(mods, stat) }] : []
      })
    })
    .slice(0, MOST_LINES)
}

function shownBy(properties: readonly unknown[]): readonly (readonly [string, string])[] {
  return properties.flatMap((raw) => {
    const { name, values } = record(raw)
    const said = list(values)
      .map((one) => words(list(one)[0], LONGEST_NAME))
      .filter(Boolean)
      .join(', ')
    const label = words(name, LONGEST_NAME)
    return label && said ? [[label, said] as const] : []
  })
}

/** The site compares its own count, which may be higher than what the item shows. */
const totalsOf = (item: Raw, shows: ReturnType<typeof shownBy>): TradeAd['totals'] =>
  Object.fromEntries(
    Object.entries(TOTALS).flatMap(([name, label]) => {
      const counted = record(item.extended)[name]
      const shown = label && shows.find(([one]) => one.startsWith(label))?.[1]
      const value = typeof counted === 'number' ? counted : numberIn(shown)
      return value === null ? [] : [[name, value]]
    })
  )

/** Null for what cannot be bought: gone, without a price, or not written as expected. */
export function readTradeAd(raw: unknown): TradeAd | null {
  const { id, listing: rawListing, item: rawItem, gone } = record(raw)
  const listing = record(rawListing)
  const item = record(rawItem)
  const { amount, currency } = record(listing.price)
  const { name: seller } = record(listing.account)
  const base = words(item.baseType, LONGEST_NAME) || words(item.typeLine, LONGEST_NAME)
  if (
    gone === true ||
    typeof id !== 'string' ||
    !base ||
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    typeof currency !== 'string' ||
    !CURRENCY.test(currency)
  ) {
    return null
  }
  const rarity =
    RARITIES.find((one) => one === String(item.rarity).toLowerCase()) ??
    RARITIES[Number(item.frameType)] ??
    'rare'
  const shows = shownBy(list(item.properties))
  const shown = shows.map(([label, said]) => `${label}: ${said}`)
  const requires = Object.fromEntries(
    shownBy(list(item.requirements)).flatMap(([label, said]) => {
      const of = REQUIREMENTS[label.slice(0, 3).toLowerCase() as keyof typeof REQUIREMENTS]
      const least = numberIn(said)
      return of && least !== null ? [[of, least]] : []
    })
  )
  const listedAt = typeof listing.indexed === 'string' ? Date.parse(listing.indexed) : Number.NaN
  return {
    id,
    seller: typeof seller === 'string' && SELLER.test(seller) ? seller : null,
    name: words(item.name, LONGEST_NAME) || null,
    base,
    rarity,
    itemLevel: numberIn(item.ilvl) || null,
    quality: numberIn(shows.find(([label]) => label.startsWith('Quality'))?.[1]) ?? null,
    runeSockets: list(item.sockets).length,
    corrupted: item.corrupted === true,
    requires,
    shows: shown.slice(0, MOST_SHOWN),
    lines: linesOf(item),
    totals: { ...totalsOf(item, shows), ...headerNumbers(shown) },
    amount,
    currency,
    // Only what is bought at once has a fee in gold, or a way into the seller's hideout.
    instant: typeof listing.fee === 'number' || typeof listing.hideout_token === 'string',
    listedAt: Number.isFinite(listedAt) ? listedAt : null
  }
}

export const adTitle = ({ name, base }: Pick<TradeAd, 'name' | 'base'>): string =>
  name === null || name === base ? base : `${name}, ${base}`

/** Whoever buys gets the same: all but the name drawn by lot. */
export function isSameItem(one: TradeAd, other: TradeAd): boolean {
  const told = (ad: TradeAd): string =>
    JSON.stringify([
      ad.rarity === 'unique' ? ad.name : null,
      ad.base,
      ad.rarity,
      ad.itemLevel,
      ad.quality,
      ad.runeSockets,
      ad.corrupted,
      Object.entries(onlyHeader(ad.totals)).toSorted(),
      ad.lines.map(({ text, kind }) => `${kind} ${text}`).toSorted()
    ])
  return told(one) === told(other)
}

export const hasSamePrice = (one: TradeAd, other: TradeAd): boolean =>
  one.amount === other.amount && one.currency === other.currency && one.instant === other.instant
