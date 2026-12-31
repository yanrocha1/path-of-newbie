// The lines of an item, for the person to say which ones count for its price.
import { linesOfItem, SEARCHED_UNWORN, type ItemLines } from './copied-lines'
import { ALL_RESISTANCES, resistanceIn, type ShownBySite } from './ad-values'
import { LEAST } from './asked-groups'
import { ARMOUR, askedOf, leastGiven, NOTHING_GIVEN } from './asked-lines'
import { offersLike, usesLeft } from './base-search'
import type { CopiedWorth } from './copied-worth'
import { onEqualFooting } from './equal-footing'
import { gemSearch } from './gem-search'
import { searchOfItem } from './item-value-search'
import { isInDefences, isOnlyInDamage } from './line-worth'
import { withoutRange, withSkillsOfMods } from './not-compared'
import type { TradeQuery, TradeStatFilter } from './trade-link'
import { readLine, type TradeStats } from './trade-stats'
import type { ValueSearch } from './value-search'
import { damageShown } from './weapon-search'
import { HEADER_NAMES, headerOf, type HeaderName } from './waystone-header'

/** A number the item shows whole, apart from its lines. */
export type AdjustNumber = ShownBySite | HeaderName | 'resistance'

/** One line of the item, as the person may ask for it. */
export type AdjustLine = {
  readonly key: string
  /** Its lines, as the item shows them; of a number, those that made it so. */
  readonly says: readonly string[]
  readonly number?: AdjustNumber
  /** What the item has. Null for a line without a number. */
  readonly value: number | null
  /** The least asked for: what counted in the value or, of a line that did not, what the app would ask. */
  readonly min: number | null
  /** The most asked for, when the person said one. */
  readonly max?: number
  readonly counted: boolean
  /** Of a line with two numbers, the site compares the middle of them. */
  readonly isMiddle?: true
  /** It already counts in this number. */
  readonly within?: AdjustNumber
  /** The site has no name for it, or the app did not understand it. */
  readonly cannot?: true
  /** It may be what makes the price, so the value is only from there up. */
  readonly isUnread?: true
}
export type AdjustChoice = {
  readonly key: string
  readonly min: number | null
  readonly max?: number
}
/** What the value came from, to tell the AI. */
export type AdjustChosen = AdjustChoice &
  Pick<AdjustLine, 'says' | 'number'> & {
    /** More than the item has of it. */
    readonly isAbove?: true
  }

export type AdjustedWorth =
  | Extract<CopiedWorth, { is: 'range' | 'none' | 'unsure' }>
  | { readonly is: 'no-price'; readonly search: TradeQuery }

type Line = AdjustLine & {
  readonly ids: readonly string[]
  /** The site has what is reduced as an increase below zero. */
  readonly isLess?: true
  /** What people pay for it, only to tell which line to let go first: the smallest. */
  readonly weight: number
}
export type Adjustable = { readonly of: ValueSearch; readonly lines: readonly Line[] }

/** Whether it has lines to choose from: neither what comes in piles nor what has none yet. */
export function isAdjustable(text: string): boolean {
  const item = gemSearch(text) ? null : linesOfItem(text)
  return (
    item !== null &&
    !item.unidentified &&
    item.rarity !== 'Normal' &&
    item.mods.length + Object.keys(item.header).length > 0
  )
}

/** A unique the app asks nothing about, for its name says it all or is not known. */
function byName(item: ItemLines, stats: TradeStats): ValueSearch | null {
  const { name, base } = item
  return name === null || base === null
    ? null
    : {
        byBase: false,
        blind: false,
        isOwn: false,
        query: {
          status: { option: 'securable' },
          name,
          type: base,
          stats: usesLeft(item, stats),
          filters: {
            type_filters: { filters: { rarity: { option: 'unique' } } },
            ...offersLike(item)
          }
        }
      }
}

const nameOf = (id: string): string => id.slice(id.indexOf('.') + 1)

/** The least that one search asked of a line; undefined when it did not ask for it. */
function askedIn(query: TradeQuery, { ids, number }: Line): { min: number | null } | undefined {
  const { equipment_filters: shown, map_filters: header } = query.filters
  const ofNumber = number && { ...shown?.filters, ...header?.filters }[number]
  if (ofNumber) {
    return { min: ofNumber.min ?? null }
  }
  const names = new Set(ids.map(nameOf))
  const found = query.stats
    .flatMap(({ filters }): readonly TradeStatFilter[] => filters as readonly TradeStatFilter[])
    .find(({ id }) => names.has(nameOf(id)))
  const { min, max } = found?.value ?? {}
  return found && { min: min ?? (max === undefined ? null : -max) }
}

const numberOf = (
  number: AdjustNumber,
  value: number,
  share: number,
  ids: string[] = []
): Line => ({
  key: number,
  number,
  says: [],
  value: Math.floor(value * 10 + 1e-6) / 10,
  min: Math.max(1, Math.floor(value * share)),
  counted: false,
  ids,
  // What the piece is, before any line of it.
  weight: Infinity
})

/** A set-apart line is what somebody may want it for, and one that pays nothing goes first. */
const SPECIAL = 100
const WEAK = { nothing: -20, little: -10 } as const

function numbersOf(item: ItemLines): readonly Line[] {
  const { shown } = LEAST.usual
  const saying = (line: Line, isOf: (one: string) => boolean): Line => ({
    ...line,
    says: item.mods.filter(isOf).map(withoutRange)
  })
  if (item.damagePerSecond !== null) {
    const isOf = (line: string): boolean => isOnlyInDamage(readLine(line).shape)
    return [saying(numberOf(...damageShown(item), shown), isOf)]
  }
  const header = HEADER_NAMES.flatMap((name) => {
    const value = item.header[name] ?? 0
    return value > 0 ? [numberOf(name, value, shown)] : []
  })
  if (SEARCHED_UNWORN.includes(item.itemClass)) {
    return header
  }
  const { defences } = onEqualFooting(item)
  const ofPiece = ARMOUR.has(item.kind)
    ? (['ar', 'ev', 'es'] as const)
        .filter((name) => defences[name] > 0)
        .map((name) =>
          saying(numberOf(name, defences[name], shown), (line) =>
            isInDefences(readLine(line).shape)
          )
        )
    : []
  const lines = [...item.implicits, ...item.mods].filter((line) => resistanceIn(line) > 0)
  const resistance = lines.reduce((sum, line) => sum + resistanceIn(line), 0)
  const least = leastGiven({ ...NOTHING_GIVEN, value: resistance }, LEAST.usual.mod)
  return [
    ...ofPiece,
    ...(resistance > 0
      ? [
          {
            ...numberOf('resistance', resistance, 1, [ALL_RESISTANCES]),
            min: least,
            says: lines.map(withoutRange)
          }
        ]
      : [])
  ]
}

/** Each line of the item once, with what the site would be asked of it. */
function linesFrom(item: ItemLines, stats: TradeStats, numbers: readonly Line[]): readonly Line[] {
  const own = item.mods.filter((line) => item.itemClass !== 'Waystones' || headerOf(line) === null)
  const { asked, compared, unsaid } = askedOf(own, item, stats, LEAST.usual.mod)
  const has = (number: AdjustNumber): boolean => numbers.some(({ key }) => key === number)
  const withinOf = (line: string): AdjustNumber | undefined => {
    const { shape } = readLine(line)
    const damage = numbers.find(({ key }) => key === 'pdps' || key === 'dps')
    return damage
      ? isOnlyInDamage(shape)
        ? damage.number
        : undefined
      : resistanceIn(line) > 0 && has('resistance')
        ? 'resistance'
        : isInDefences(shape)
          ? numbers.find(({ key }) => key === 'ar' || key === 'ev' || key === 'es')?.number
          : undefined
  }
  const known = asked.flatMap(({ filters, like, worth, weak, isSpecial }): readonly Line[] => {
    const [first] = filters
    const line = like?.says?.[0]
    if (!first || line === undefined) {
      return []
    }
    const { min, max } = first.value ?? {}
    const within = withinOf(line)
    const isPlain = first.value === undefined
    return [
      {
        key: `line ${readLine(line).shape}`,
        says: like!.says!,
        value: isPlain ? null : Math.floor(like!.value * 100 + 1e-6) / 100,
        min: min ?? (max === undefined ? null : -max),
        counted: false,
        ids: filters.map(({ id }) => id),
        weight: worth + (weak ? WEAK[weak] : 0) + (isSpecial || like!.isFractured ? SPECIAL : 0),
        ...(max !== undefined && { isLess: true }),
        ...(!isPlain && readLine(line).numbers.length > 1 && { isMiddle: true }),
        ...(within && { within })
      }
    ]
  })
  const order = own.map(withoutRange)
  const unknown = [...unsaid, ...compared.flatMap(({ says = [] }) => says)]
  return [
    ...known.toSorted((a, b) => order.indexOf(a.says[0]!) - order.indexOf(b.says[0]!)),
    ...cannotAsk(unknown, true)
  ]
}

const cannotAsk = (says: readonly string[], isUnread = false): readonly Line[] =>
  [...new Set(says)].map((line) => ({
    key: `cannot ${line}`,
    says: [line],
    value: null,
    min: null,
    counted: false,
    cannot: true,
    ids: [],
    weight: Infinity,
    ...(isUnread && { isUnread: true })
  }))

/** Every line of a copied item, and the app's own search it starts from. Null when the app knows no search
 *  for it. `countedIn`: the search its value came from. */
export async function adjustableOf(
  text: string,
  known: Parameters<typeof searchOfItem>[1],
  missed: readonly string[] = [],
  countedIn?: TradeQuery
): Promise<Adjustable | null> {
  const copied = isAdjustable(text) ? linesOfItem(text) : null
  if (!copied) {
    return null
  }
  const [search, stats, bases] = await Promise.all([
    searchOfItem(text, known, missed),
    known.stats(),
    known.bases?.() ?? new Map()
  ])
  const item = withSkillsOfMods(copied, bases, stats)
  const of = search ?? (item.rarity === 'Unique' ? byName(item, stats) : null)
  if (!of) {
    return null
  }
  const numbers = numbersOf(item)
  const lines = [...numbers, ...linesFrom(item, stats, numbers)]
  const isUnworn = SEARCHED_UNWORN.includes(item.itemClass)
  const said = new Set(lines.flatMap(({ says }) => says))
  // What a base, an enchantment or a skill gives is on the item too, and the site is never asked for it.
  const isNew = (line: string): boolean => !said.has(line)
  const unread = missed
    .filter((line) => !line.includes('(rune)'))
    .map(withoutRange)
    .filter(isNew)
  const others = [...(isUnworn ? [] : item.implicits), ...item.enchants, ...item.grants]
    .map(withoutRange)
    .filter((line) => isNew(line) && !unread.includes(line))
  const counted = countedIn ?? of.query
  return {
    of,
    lines: [...lines, ...cannotAsk(unread, true), ...cannotAsk(others)].map((line) => {
      if (line.cannot) {
        // Every unique of that name has the same ones, but for those its own search stumbled on.
        const isOfName =
          item.rarity === 'Unique' && !missed.map(withoutRange).includes(line.says[0]!)
        const { isUnread: _same, ...rest } = line
        return isOfName && !of.unsaid?.includes(line.says[0]!) ? rest : line
      }
      const least = askedIn(counted, line)
      return least ? { ...line, counted: true, min: least.min ?? line.min } : line
    })
  }
}

/** What the screen is given of them. */
export const shownLines = ({ lines }: Adjustable): readonly AdjustLine[] =>
  lines.map(({ ids: _ids, isLess: _less, weight: _weight, ...line }) => line)

/** How much less than the item the person lets the others have, in percent. */
export const SLACKS = [0, 10, 20] as const
export type Slack = (typeof SLACKS)[number]

/** Never less than that part of it: of 3 levels, a tenth less is still 3. */
export function leastWith(value: number, slack: Slack): number {
  const least = (value * (100 - slack)) / 100
  const digits = Number.isInteger(value) ? 1 : 100
  return Math.ceil(least * digits - 1e-6) / digits
}

/** All the site takes, each with at least what the item has. Only the sum of the resistances begins out: it is no
 *  line of the item, and it would still hold a resistance the person let go. */
export const everyLine = <One extends AdjustLine>(lines: readonly One[]): readonly One[] =>
  lines.map((line) =>
    line.cannot
      ? line
      : {
          ...line,
          counted: line.number !== 'resistance' && (line.value === null || line.value > 0),
          min: line.value === null ? null : leastWith(line.value, 0)
        }
  )

/** Marked as the person chose them last. */
export const asChosen = (
  lines: readonly AdjustLine[],
  chose: readonly AdjustChoice[]
): readonly AdjustLine[] =>
  lines.map((line) => {
    const own = chose.find(({ key }) => key === line.key)
    return own
      ? { ...line, min: own.min, ...(own.max !== undefined && { max: own.max }), counted: true }
      : { ...line, counted: false }
  })
