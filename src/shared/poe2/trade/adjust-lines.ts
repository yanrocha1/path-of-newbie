// The lines of an item, for the person to say which ones count for its price.
import { linesOfItem, SEARCHED_UNWORN, type ItemLines } from './copied-lines'
import { ALL_RESISTANCES, resistanceIn, type ShownBySite } from './ad-values'
import { LEAST } from './asked-groups'
import { ARMOUR, leastGiven, NOTHING_GIVEN } from './asked-lines'
import { offersLike, usesLeft } from './base-search'
import type { CopiedWorth } from './copied-worth'
import { onEqualFooting } from './equal-footing'
import { gemSearch } from './gem-search'
import { searchOfItem } from './item-value-search'
import { isInDefences, isOnlyInDamage } from './line-worth'
import { cannotAsk, implicitsFrom, linesFrom } from './lines-of-item'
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
  /** The person chose these two numbers before. */
  readonly isChosen?: true
  readonly counted: boolean
  /** Of a line with two numbers, the site compares the middle of them. */
  readonly isMiddle?: true
  /** The base gives it. */
  readonly isImplicit?: true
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

export type Line = AdjustLine & {
  readonly ids: readonly string[]
  /** The site has what is reduced as an increase below zero. */
  readonly isLess?: true
  /** What people pay for it, only to tell which line to let go first: the smallest. */
  readonly weight: number
}
export type Adjustable = {
  readonly of: ValueSearch
  readonly lines: readonly Line[]
  /** Some of what it says was not understood. */
  readonly hasUnread: boolean
  /** All it says, also what is never asked for. */
  readonly item: ItemLines
}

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

/** What a base gives is never the same line as one of the item's own. */
const nameOf = (id: string): string =>
  id.startsWith('implicit.') ? id : id.slice(id.indexOf('.') + 1)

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
  const isOfBase = (line: string): boolean => line.endsWith(' (implicit)')
  const own = item.mods.filter((line) => item.itemClass !== 'Waystones' || headerOf(line) === null)
  const lines = [...numbers, ...linesFrom(own, item, stats, numbers)]
  // Of a tablet it says which one it is, and that is asked for apart.
  const implicits = SEARCHED_UNWORN.includes(item.itemClass)
    ? []
    : implicitsFrom(item, stats, numbers, missed)
  // A sum has the words of other lines, and is none of them.
  const said = new Set(lines.flatMap(({ number, says }) => (number ? [] : says)))
  // What an enchantment or a skill gives is on the item too, and the site is never asked for it.
  const isNew = (line: string): boolean => !said.has(line)
  const unread = missed
    .filter((line) => !line.includes('(rune)') && !(implicits.length > 0 && isOfBase(line)))
    .map(withoutRange)
    .filter(isNew)
  const others = [...item.enchants, ...item.grants]
    .map(withoutRange)
    .filter((line) => isNew(line) && !unread.includes(line))
  const stumbled = new Set(missed.map((line) => withoutRange(line.replace(/ \(implicit\)$/, ''))))
  const counted = countedIn ?? of.query
  return {
    of,
    item,
    hasUnread:
      missed.some((line) => !line.includes('(rune)')) || lines.some((line) => line.isUnread),
    lines: [...lines, ...implicits, ...cannotAsk(unread, true), ...cannotAsk(others)].map((own) => {
      // Every unique of that name has the same ones, but for those its own search stumbled on.
      const isOfName =
        own.isUnread &&
        item.rarity === 'Unique' &&
        !stumbled.has(own.says[0]!) &&
        !of.unsaid?.includes(own.says[0]!)
      const { isUnread: _same, ...rest } = own
      const line: Line = isOfName ? rest : own
      if (line.cannot) {
        return line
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

/** Below this, half a point more or less is still told apart. */
const WHOLE_FROM = 10
const digitsOf = (value: number): number =>
  Number.isInteger(value) || value >= WHOLE_FROM ? 1 : Number.isInteger(value * 10) ? 10 : 100

/** From that much less to that much more, rounded inwards so that none is further from the item than that,
 *  and the item itself is always within. Of 3 levels a tenth is nothing, and it is still 3. */
export function rangeWith(
  value: number,
  slack: Slack
): { readonly min: number; readonly max: number } {
  if (value < 0) {
    const { min, max } = rangeWith(-value, slack)
    return { min: -max, max: -min }
  }
  const step = (value * slack) / 100
  if (Number.isInteger(value) && step < 1) {
    return { min: value, max: value }
  }
  const digits = digitsOf(value)
  return {
    min: Math.min(value, Math.ceil((value - step) * digits - 1e-6) / digits),
    max: Math.max(value, Math.floor((value + step) * digits + 1e-6) / digits)
  }
}

/** Marked as the person chose them last. */
export const asChosen = (
  lines: readonly AdjustLine[],
  chose: readonly AdjustChoice[]
): readonly AdjustLine[] =>
  lines.map((line) => {
    const own = chose.find(({ key }) => key === line.key)
    return own
      ? {
          ...line,
          min: own.min,
          ...(own.max !== undefined && { max: own.max }),
          isChosen: true,
          counted: true
        }
      : { ...line, counted: false }
  })
