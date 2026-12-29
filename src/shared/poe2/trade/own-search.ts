import { LEAST } from './asked-groups'
import { askedOf, nameOnSite } from './asked-lines'
import type { CopiedWorth } from './copied-worth'
import type { ItemLines } from './copied-lines'
import { isInDamage, isInDefences } from './line-worth'
import type { NotCompared } from './not-compared'
import type { TradeQuery, TradeStatFilter } from './trade-link'
import { fracturedShape, readLine, type TradeStats } from './trade-stats'
import type { ValueSearch } from './value-search'

/** What sets the item apart and the site can be asked for, in a search of its own. */
export type OwnSearch = {
  readonly query: TradeQuery
  /** What it asks for, that the first search did not. */
  readonly of: readonly NotCompared['is'][]
}

/** One that pays less, or is counted in what the piece shows, asks the same made in any way. */
const PAID = 2.5

/** The dearest of its fractured lines, asked for as such. */
function fracturedLine(item: ItemLines, stats: TradeStats): readonly TradeStatFilter[] {
  const lines = [...item.fracturedLines].flatMap((line) => {
    const [asked] = askedOf([line], item, stats, LEAST.usual.mod).asked
    const name = nameOnSite(readLine(line).shape, item, stats)
    const [id] = stats.get(fracturedShape(name ?? '')) ?? []
    const { shape } = readLine(line)
    return asked && id && asked.worth >= PAID && !isInDefences(shape) && !isInDamage(shape)
      ? [{ worth: asked.worth, filter: { ...asked.filters[0], id } }]
      : []
  })
  return lines
    .toSorted((a, b) => b.worth - a.worth)
    .slice(0, 1)
    .map(({ filter }) => filter)
}

/** Who buys a fractured line builds the rest around it, so it is looked for alone. */
export function ownSearch(
  item: ItemLines,
  { filters, stats: asked, ...query }: TradeQuery,
  stats: TradeStats,
  sockets: { readonly rune_sockets?: { readonly min: number } }
): OwnSearch | null {
  const line = fracturedLine(item, stats)
  const isFractured = line.length > 0
  const hasSockets = sockets.rune_sockets !== undefined
  if (item.rarity !== 'Rare' || !isFractured) {
    return null
  }
  const { equipment_filters: shown, req_filters: level, ...others } = filters
  return {
    of: [
      ...(isFractured ? ['fractured' as const] : []),
      ...(hasSockets ? ['sockets' as const] : [])
    ],
    query: {
      ...query,
      stats: isFractured ? [{ type: 'and', filters: line }] : asked,
      filters: {
        ...others,
        ...(!isFractured && level && { req_filters: level }),
        ...(hasSockets && {
          equipment_filters: { filters: { ...(!isFractured && shown?.filters), ...sockets } }
        })
      }
    }
  }
}

/** A line that pays for the item by itself. */
const PAYS_ALONE = 4.5
/** Up to this, what the ones without it ask is no news of what the item is worth. */
const LITTLE = { divine: 0.25, exalted: 50 }

/** When what was found says nothing: nobody agrees on a price, or they ask for little and do not have what
 *  makes the item. What they lack, or null when it does say something. */
export function whyUnsure(
  { like = [], own }: ValueSearch,
  { low, currency, atLeast, scattered, lacks = [] }: Extract<CopiedWorth, { is: 'range' }>,
  inExalted: (currency: string) => number | null
): readonly NotCompared[] | null {
  const divine = inExalted('divine')
  const little = divine === null ? LITTLE.exalted : divine * LITTLE.divine
  const makesIt = (one: NotCompared): boolean =>
    one.is === 'line'
      ? like.some(({ worth, says = [] }) => worth >= PAYS_ALONE && says.includes(one.text))
      : one.is === 'skill' || own?.of.includes(one.is) === true
  const isLittle = atLeast === true && low * (inExalted(currency) ?? 1) <= little
  // What makes it comes first: no more than two are said.
  const missing = isLittle
    ? lacks.toSorted((a, b) => Number(makesIt(b)) - Number(makesIt(a)))
    : lacks
  return scattered || (missing.some(makesIt) && isLittle) ? missing : null
}
