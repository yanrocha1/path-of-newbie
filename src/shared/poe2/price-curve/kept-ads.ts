import { kindOfClass, type CopiedKind } from '../copied-item/item-text'
import { readTradeAd, type TradeAd } from '../trade-tools/trade-ad'
import type { CurvePoint } from './curve'
import { ruledBy } from './ruling-number'

/** An ad the app already read for a copied item, as it is kept on this computer. Nothing of who sells it
 *  nor of the ad itself, and it never leaves the computer. */
export type KeptAd = {
  /** When it was read, in ms; all of one answer have the same. */
  readonly at: number
  /** When it was put for sale, in ms. */
  readonly posted: number | null
  readonly amount: number
  /** The site's own short name, as "exalted" or "alch". */
  readonly currency: string
  /** The rates of the hour it was read, in exalted: of what it asks in, and of a divine. */
  readonly rate: number
  readonly divine: number
  readonly kind: CopiedKind
  readonly base: string
  readonly itemLevel: number | null
  /** Its own mods, each with its tier as the site writes it, "P1" or "S3". */
  readonly lines: readonly (readonly [text: string, tier: string | null])[]
  /** With 20 of quality, as the site compares them. */
  readonly ar: number
  readonly ev: number
  readonly es: number
  readonly pdps: number
  readonly dps: number
  readonly sockets: number
  readonly corrupted: boolean
}

export const MOST_KEPT_ADS = 1500
export const KEPT_ADS_MS = 14 * 24 * 60 * 60_000
const HOUR = 60 * 60_000
/** Anything further ahead is a clock that was wrong. */
const CLOCK_MS = 5 * 60_000
const FULL_QUALITY = 20
const MOST_LINES = 20
const LONGEST_LINE = 200
const TIER = /^[A-Z]{0,2}\d{1,2}$/
const NOT_ITS_OWN: readonly string[] = ['implicit', 'rune', 'enchant']
const PLURALS: Readonly<Record<string, string>> = {
  Staff: 'Staves',
  Quarterstaff: 'Quarterstaves',
  Focus: 'Foci'
}

type Raw = Readonly<Record<string, unknown>>
const isRecord = (raw: unknown): raw is Raw => typeof raw === 'object' && raw !== null
const record = (raw: unknown): Raw => (isRecord(raw) ? raw : {})
const list = (raw: unknown): readonly unknown[] => (Array.isArray(raw) ? raw : [])
const isNumber = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw)
/** The site writes some words as "[BodyArmour|Body Armour]". */
const words = (raw: unknown): string =>
  typeof raw === 'string' ? raw.replace(/\[(?:[^[\]|]*\|)?([^[\]|]*)\]/g, '$1').trim() : ''

/** The site names the kind of piece in the singular, as the first thing the piece shows. */
export function kindOfSiteName(name: string): CopiedKind | null {
  const one = name.replace(' Handed ', ' Hand ')
  return kindOfClass(one) ?? kindOfClass(PLURALS[one] ?? `${one}s`)
}

/** The tier of each mod, by its words. */
function tiersIn(item: Raw): ReadonlyMap<string, string> {
  const extended = record(item.extended)
  const tiers = new Map<string, string>()
  const add = (text: string, mod: unknown): void => {
    const { tier } = record(mod)
    if (text && typeof tier === 'string' && TIER.test(tier)) {
      tiers.set(text, tier)
    }
  }
  for (const kind of ['explicit', 'fractured', 'crafted', 'desecrated']) {
    const hashes = list(record(extended.hashes)[kind])
    const mods = list(record(extended.mods)[kind])
    list(item[`${kind}Mods`]).forEach((raw, at) => {
      if (typeof raw === 'string') {
        // Written apart, each line has the place of its mod in the other list.
        const of = list(list(hashes[at])[1])[0]
        add(words(raw), isNumber(of) ? mods[of] : undefined)
      } else {
        add(words(record(raw).description), list(record(raw).mods)[0])
      }
    })
  }
  return tiers
}

function numbersOf({ totals, quality }: TradeAd, item: Raw) {
  const extended = record(item.extended)
  const fair = (100 + Math.max(FULL_QUALITY, quality ?? 0)) / (100 + (quality ?? 0))
  // The site's own count already has the quality in it; what the piece shows does not.
  const defence = (name: 'ar' | 'ev' | 'es'): number =>
    isNumber(extended[name]) ? extended[name] : (totals[name] ?? 0) * fair
  return {
    ar: defence('ar'),
    ev: defence('ev'),
    es: defence('es'),
    pdps: totals.pdps ?? 0,
    dps: totals.dps ?? 0
  }
}

/** What is kept of one answer of the site, whole as it came. Only rare pieces that are worn: of the others
 *  the name or the pile makes the price. Without a rate of now, nothing: later nobody could tell what was
 *  asked. */
export function adsToKeep(
  raw: unknown,
  at: number,
  inExalted: (currency: string) => number | null
): readonly KeptAd[] {
  const divine = inExalted('divine')
  if (!divine) {
    return []
  }
  return list(record(raw).result).flatMap((one): readonly KeptAd[] => {
    const ad = readTradeAd(one)
    const item = record(record(one).item)
    const kind = kindOfSiteName(words(record(list(item.properties)[0]).name))
    const rate = ad && inExalted(ad.currency)
    if (!ad || !rate || !kind || ad.rarity !== 'rare' || !ad.instant) {
      return []
    }
    const tiers = tiersIn(item)
    return [
      {
        at,
        posted: ad.listedAt,
        amount: ad.amount,
        currency: ad.currency,
        rate,
        divine,
        kind,
        base: ad.base,
        itemLevel: ad.itemLevel,
        lines: ad.lines
          .filter((line) => !NOT_ITS_OWN.includes(line.kind))
          .slice(0, MOST_LINES)
          .map(({ text }) => [text.slice(0, LONGEST_LINE), tiers.get(text) ?? null] as const),
        ...numbersOf(ad, item),
        sockets: ad.runeSockets,
        corrupted: ad.corrupted
      }
    ]
  })
}

/** The same piece seen again, even at another price. */
const pieceOf = ({
  kind,
  base,
  itemLevel,
  lines,
  ar,
  ev,
  es,
  pdps,
  dps,
  sockets
}: KeptAd): string => JSON.stringify([kind, base, itemLevel, lines, ar, ev, es, pdps, dps, sockets])

/** The newest of each piece, the newest first, inside the days and the size that are kept. */
export function keptWith(
  kept: readonly KeptAd[],
  seen: readonly KeptAd[],
  now: number
): readonly KeptAd[] {
  const pieces = new Set<string>()
  return [...seen, ...kept]
    .filter(({ at }) => now - at <= KEPT_ADS_MS && at - now <= CLOCK_MS)
    .toSorted((a, b) => b.at - a.at)
    .filter((ad) => {
      const piece = pieceOf(ad)
      return !pieces.has(piece) && pieces.add(piece)
    })
    .slice(0, MOST_KEPT_ADS)
}

function readKeptAd(raw: unknown): KeptAd | null {
  const { at, posted, amount, currency, rate, divine, kind, base, itemLevel, lines, ...rest } =
    record(raw)
  const { ar, ev, es, pdps, dps, sockets, corrupted } = rest
  const known = typeof kind === 'string' ? KIND_NAMES.get(kind) : undefined
  const isPositive = (one: unknown): one is number => isNumber(one) && one > 0
  if (
    !known ||
    typeof base !== 'string' ||
    typeof currency !== 'string' ||
    !isPositive(at) ||
    !isPositive(amount) ||
    !isPositive(rate) ||
    !isPositive(divine) ||
    !Array.isArray(lines)
  ) {
    return null
  }
  const number = (one: unknown): number => (isPositive(one) ? one : 0)
  return {
    at,
    posted: isNumber(posted) ? posted : null,
    amount,
    currency,
    rate,
    divine,
    kind: known,
    base,
    itemLevel: isNumber(itemLevel) ? itemLevel : null,
    lines: lines.flatMap((line) => {
      const [text, tier] = list(line)
      return typeof text === 'string'
        ? [[text, typeof tier === 'string' ? tier : null] as const]
        : []
    }),
    ar: number(ar),
    ev: number(ev),
    es: number(es),
    pdps: number(pdps),
    dps: number(dps),
    sockets: number(sockets),
    corrupted: corrupted === true
  }
}

const KIND_NAMES: ReadonlyMap<string, CopiedKind> = new Map(
  [
    'Ring',
    'Amulet',
    'Belt',
    'Body Armour',
    'Helmet',
    'Gloves',
    'Boots',
    'Shield',
    'Buckler',
    'Focus',
    'Quiver',
    'Wand',
    'Staff',
    'Quarterstaff',
    'Sceptre',
    'One Hand Mace',
    'Two Hand Mace',
    'One Hand Axe',
    'Two Hand Axe',
    'One Hand Sword',
    'Two Hand Sword',
    'Bow',
    'Crossbow',
    'Spear',
    'Flail',
    'Claw',
    'Dagger',
    'Talisman',
    'Trap',
    'Jewel'
  ].flatMap((name) => {
    const kind = kindOfSiteName(name)
    return kind ? [[kind, kind] as const] : []
  })
)

/** The file as it is on the disk. Of another league, or not as expected, it is empty. */
export function readKeptAds(raw: unknown, league: string, now: number): readonly KeptAd[] {
  const { version, league: of, ads } = record(raw)
  return version === 1 && of === league
    ? keptWith(
        [],
        list(ads).flatMap((one) => readKeptAd(one) ?? []),
        now
      )
    : []
}

export const writtenAds = (ads: readonly KeptAd[], league: string): string =>
  JSON.stringify({ version: 1, league, ads })

/** Null for a piece without a number that rules it. */
export function pointOf(ad: KeptAd): CurvePoint | null {
  const ruled = ruledBy(
    ad.kind,
    ad,
    ad.lines.map(([text]) => text)
  )
  return typeof ruled === 'string'
    ? null
    : {
        ...ruled,
        divines: (ad.amount * ad.rate) / ad.divine,
        readAt: ad.at,
        hours: ad.posted === null ? null : Math.max(0, ad.at - ad.posted) / HOUR
      }
}
