import { itemKind, type ItemKind } from '../build/item-kinds'
import type { TradeQuery, TradeStatFilter, TradeStatGroup } from '../trade/trade-link'
import type { TradeStats } from '../trade/trade-stats'
import type { UniqueRolls } from '../trade/unique-rolls'
import { byName, LEAST_OF, mostOf, WAYSTONE_FIELDS, type AskedNumbers } from './asked-numbers'
import type { NamesInEnglish } from './names-in-english'
import { PIECES, type AnyPiece, type Mechanic } from './pieces'
import { readAskedLine, type AskedLine, type StatTexts } from './stat-texts'
import type { UnsureAsk } from './unsure-asks'
import { askedOfWaystone, onlyOfWaystone } from './waystone-asked'
import {
  ASK_FIRST,
  baseOfUnique,
  otherPiece,
  pieceNamed,
  readName,
  uniqueNamed,
  type MayAsk,
  type Sought
} from './wanted-parts'

export type WantedItem = {
  readonly piece?: AnyPiece
  readonly base?: string
  readonly unique?: string
  readonly mechanic?: Mechanic
  readonly lines: readonly AskedLine[]
  readonly unwanted: readonly AskedLine[]
  readonly numbers: AskedNumbers
  readonly maxPrice?: number
  readonly currency: string
  readonly instantOnly: boolean
  readonly corruptedToo: boolean
  /** Only for a link to look through: it may be as wide as the player likes. */
  readonly isOpen?: boolean
}

export type WantedSearch =
  | {
      readonly query: TradeQuery
      readonly sought: Sought
      /** What it asks for that was never seen working, and what it no longer asks for. */
      readonly unsure: readonly UnsureAsk[]
      readonly leftOut: readonly UnsureAsk[]
    }
  /** It comes in piles and has no ads. */
  | { readonly pile: string }
  /** Too open: the one thing to ask the player. */
  | { readonly ask: string }
  /** What has to be corrected first; nothing was asked of the site. */
  | { readonly wrong: readonly string[] }

const MOST_IDS = 30
const orNothing = <K extends string, V extends object>(
  key: K,
  filters: V
): Partial<Record<K, { readonly filters: V }>> =>
  Object.keys(filters).length > 0 ? ({ [key]: { filters } } as Record<K, { filters: V }>) : {}

export type KnownNames = {
  readonly stats: TradeStats
  readonly texts: StatTexts
  readonly uniques: UniqueRolls
  readonly inExalted: (currency: string) => number | null
  readonly isPile?: (name: string) => boolean
  /** Only once something was not understood in English. */
  readonly inEnglish?: NamesInEnglish | null
  /** What the site did not take since the app was opened. */
  readonly refused?: ReadonlySet<UnsureAsk>
}

const orList = (names: readonly string[]): string => names.map((one) => `"${one}"`).join(' or ')
const NO_LINES_OF_GEM = 'A gem has no "lines" nor "without": leave them out.'
const UNCUT_WITHOUT_LEVEL = /^Uncut \w+ Gem$/

export function wantedSearch(asked: WantedItem, known: KnownNames): WantedSearch {
  const { inEnglish = null, refused, isPile = () => false } = known
  const named = asked.base === undefined ? null : pieceNamed(asked.base)
  const wanted: WantedItem = named
    ? {
        ...asked,
        base: undefined,
        piece: named.piece,
        mechanic: named.mechanic ?? asked.mechanic,
        numbers: { ...asked.numbers, ...(named.tier !== undefined && { tier: named.tier }) }
      }
    : asked
  const { numbers, maxPrice, currency, mechanic } = wanted
  const isOfWaystone = WAYSTONE_FIELDS.some((field) => numbers[field] !== undefined)
  const isNamed = wanted.base !== undefined || wanted.unique !== undefined
  const piece =
    wanted.piece ??
    (isNamed
      ? undefined
      : mechanic !== undefined || numbers.min_uses !== undefined
        ? 'tablet'
        : numbers.tier !== undefined || isOfWaystone
          ? 'waystone'
          : undefined)
  const ofWaystone = piece === 'waystone' ? askedOfWaystone(wanted, inEnglish) : null
  const wrong: string[] = [...(ofWaystone?.wrong ?? onlyOfWaystone(numbers))]
  const unsure = new Set<UnsureAsk>()
  const leftOut = new Set<UnsureAsk>()
  const may: MayAsk = (what) => {
    const isRefused = refused?.has(what) === true
    ;(isRefused ? leftOut : unsure).add(what)
    return !isRefused
  }

  const unique =
    wanted.unique === undefined ? undefined : (uniqueNamed(wanted.unique, inEnglish) ?? undefined)
  let base: string | undefined
  let gem: string | undefined
  if (wanted.base !== undefined) {
    const read = readName(wanted.base, isPile, inEnglish)
    const [found] = read
    if (read.length > 1) {
      wrong.push(
        `"${wanted.base}" may be ${orList(read.map(({ name }) => name))}. Say in "base" which.`
      )
    } else if (!found) {
      wrong.push(
        `"${wanted.base}" is not the exact name of a base, of a gem or of what comes in piles. Use "piece" for any base.`
      )
    } else if (found.is === 'pile') {
      const level = numbers.min_gem_level
      const isOpen = UNCUT_WITHOUT_LEVEL.test(found.name)
      return isOpen && level === undefined
        ? { ask: 'of which level the uncut gem is' }
        : { pile: isOpen ? `${found.name} (Level ${level})` : found.name }
    } else if (found.is === 'gem') {
      gem = found.name
    } else {
      base = found.name
    }
  }
  if (wanted.unique !== undefined && unique === undefined) {
    wrong.push(`"${wanted.unique}" is not the name of a unique the app knows.`)
  } else if (unique !== undefined && wanted.base === undefined) {
    const bases = [...new Set(baseOfUnique(unique, known.uniques))]
    base = bases[0]
    if (bases.length !== 1) {
      wrong.push(
        bases.length > 1
          ? `${unique} exists on more than one base. Say in "base" which: ${bases.join(', ')}.`
          : `Say in "base" the base of ${unique}.`
      )
    }
  }
  if (piece === undefined && !isNamed) {
    wrong.push('Say what to look for: "piece", "base" or "unique".')
  }

  let sought: Sought = { of: 'worn', kind: base ? itemKind(base) : null, type: base }
  const isOther = piece !== undefined && !Object.hasOwn(PIECES, piece)
  if (gem !== undefined) {
    sought = { of: 'gem', kind: null, type: gem }
    if (wanted.lines.length + wanted.unwanted.length > 0) {
      wrong.push(NO_LINES_OF_GEM)
    }
  } else if (isOther && base === undefined && wrong.length === 0) {
    const other = piece as keyof typeof ASK_FIRST
    const isVague =
      wanted.lines.length + wanted.unwanted.length === 0 &&
      !isOfWaystone &&
      [mechanic, numbers.tier, numbers.min_uses].every((one) => one === undefined)
    if (isVague && !wanted.isOpen) {
      return { ask: ASK_FIRST[other] }
    }
    const found = otherPiece(other, { mechanic, tier: numbers.tier, uses: numbers.min_uses }, may)
    if (typeof found === 'string') {
      wrong.push(found)
    } else {
      sought = found
    }
  } else if (piece !== undefined && !isOther) {
    const [category, kind] = PIECES[piece as keyof typeof PIECES]
    sought = { ...sought, kind, ...(base === undefined && { category }) }
  }

  const { kind } = sought
  /** Each line, by one of the site's numbers or by any of a few. */
  const filtersOf = (lines: readonly AskedLine[]): readonly (readonly TradeStatFilter[])[] =>
    lines.flatMap((one) => {
      const ways = [one, ...(inEnglish?.lines(one.line) ?? []).map((line) => ({ ...one, line }))]
      const reads = ways.map((way) => readAskedLine(way, kind, known.stats, known.texts))
      const read = reads.find((way) => 'filters' in way) ?? reads.at(-1)!
      if ('filters' in read) {
        const isChoice = read.filters.some(({ id }) => id.includes('|'))
        return isChoice && !may('choice') ? [] : [read.filters]
      }
      wrong.push(
        `The line "${one.line}" is not known to the site. ${
          read.like.length > 0
            ? `The closest ones: ${read.like.map((like) => `"${like}"`).join('; ')}.`
            : 'Write it in English, as the game does.'
        }`
      )
      return []
    })
  const single: TradeStatFilter[] = []
  const oneOf: TradeStatGroup[] = []
  for (const filters of filtersOf(ofWaystone?.lines ?? wanted.lines)) {
    if (filters.length === 1) {
      single.push(...filters)
    } else {
      oneOf.push({ type: 'count', value: { min: 1 }, filters })
    }
  }
  const unwanted = filtersOf(wanted.unwanted).flat()
  const not: TradeStatGroup[] = unwanted.length > 0 ? [{ type: 'not', filters: unwanted }] : []
  const many = [...oneOf, ...not].reduce((sum, { filters }) => sum + filters.length, single.length)
  if (many > MOST_IDS) {
    wrong.push('Too many lines for one search. Keep the ones that matter most.')
  }
  if (wrong.length > 0) {
    return { wrong }
  }
  const rate = known.inExalted(currency)
  const price: Record<string, { readonly max: number; readonly option?: string }> =
    maxPrice === undefined
      ? {}
      : {
          // In exalted, the site converts what is asked in any other.
          price:
            rate === null
              ? { max: maxPrice, option: currency }
              : { max: Math.round(maxPrice * rate * 100) / 100 }
        }
  const isWorn = sought.of === 'worn'
  const { min_gem_level: gemLevel, min_quality: quality, min_rune_sockets: sockets } = numbers
  const ofGem =
    gem === undefined
      ? {}
      : {
          ...(gemLevel !== undefined && may('gemLevel') && { gem_level: { min: gemLevel } }),
          ...(sockets !== undefined && may('gemSockets') && { gem_sockets: { min: sockets } })
        }
  const { type, category, stats = [] } = sought
  const header = ofWaystone?.filters ?? {}
  const hasHeader = Object.keys(header).length > 0 && may('waystoneNumbers')
  const query: TradeQuery = {
    status: { option: wanted.instantOnly ? 'securable' : 'available' },
    ...(unique !== undefined && { name: unique }),
    ...(type !== undefined && { type }),
    stats: [{ type: 'and', filters: single }, ...oneOf, ...stats, ...not],
    filters: {
      type_filters: {
        filters: {
          ...(category !== undefined && { category: { option: category } }),
          ...(unique !== undefined && { rarity: { option: 'unique' } }),
          ...(quality !== undefined && { quality: { min: quality } })
        }
      },
      ...(isWorn && {
        ...orNothing('req_filters', byName(numbers, mostOf(sought.kind as ItemKind | null), 'max')),
        ...orNothing('equipment_filters', byName(numbers, LEAST_OF, 'min'))
      }),
      ...orNothing('misc_filters', {
        ...ofGem,
        ...(!wanted.corruptedToo && { corrupted: { option: 'false' } })
      }),
      ...(hasHeader && { map_filters: { filters: header } }),
      ...orNothing('trade_filters', price)
    }
  }
  return { query, sought, unsure: [...unsure], leftOut: [...leftOut] }
}
