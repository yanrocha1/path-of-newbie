// The search made again with the lines the person chose. It starts from the app's own search of the item, so
// what it is and its state stay the same, and only what is asked of it changes.
import { resistanceIn } from './ad-values'
import type { Adjustable, AdjustChosen } from './adjust-lines'
import type { LikePart } from './likeness'
import type { TradeStatGroup } from './trade-link'
import { USES_LEFT } from './unsure-filters'
import type { ValueSearch } from './value-search'

const MOST = 1_000_000

/** Which tablet it is and how many uses are left: no line of it. */
const isOfItself = ({ type, filters }: TradeStatGroup): boolean =>
  type === 'and' || filters.some(({ id }) => id === USES_LEFT)

/** Only of a line that is below zero in the item may it be that too. */
const isAmount = (value: unknown, isBelow: boolean): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  (value > 0 || isBelow) &&
  Math.abs(value) <= MOST

/** The choice as the screen sent it, against the lines of this very item. Null when it is not of it, or asks
 *  for nothing. */
export function chosenOf(of: Adjustable, said: unknown): readonly AdjustChosen[] | null {
  const { lines } = of
  if (!Array.isArray(said) || said.length === 0 || said.length > lines.length) {
    return null
  }
  const wanted = new Map<unknown, { min?: unknown; max?: unknown }>(
    said.map((one) => [one?.key, one ?? {}])
  )
  const chosen = lines
    .filter(({ key, cannot }) => wanted.has(key) && !cannot)
    .map(({ key, says, number, value }) => {
      const { min: least, max: most = null } = wanted.get(key)!
      const min = (value === null ? null : least) as number | null
      const max = (value === null ? null : most) as number | null
      return {
        key,
        says,
        min,
        ...(max !== null && { max }),
        ...(number && { number }),
        ...(min !== null && value !== null && min > value && ({ isAbove: true } as const))
      }
    })
  const below = new Set(lines.flatMap(({ key, value }) => ((value ?? 0) < 0 ? [key] : [])))
  const isWhole = chosen.every(
    ({ key, min, max }) =>
      (min === null || isAmount(min, below.has(key))) &&
      (max === undefined || (isAmount(max, below.has(key)) && (min === null || max >= min)))
  )
  return isWhole && chosen.length === said.length && wanted.size === said.length ? chosen : null
}

/** Its words and the site's names of it, as an ad has them. */
export const keysOf = ({
  ids,
  number,
  isLess,
  key
}: Adjustable['lines'][number]): readonly string[] => [
  ...(number && ids.length === 0 ? [number] : []),
  ...(isLess ? [] : ids),
  ...(number ? [] : [key.replace(/^line /, '')])
]

/** The search for the lines the person chose, all of them, each with the least they said. The others neither
 *  make one for sale worse nor better: the person said that they do not count. */
export function adjustedSearch(
  { of, lines }: Adjustable,
  chosen: readonly AdjustChosen[]
): ValueSearch {
  const { query } = of
  const { equipment_filters: shown, map_filters: _header, ...filters } = query.filters
  const parts = chosen.flatMap((one) => {
    const line = lines.find(({ key }) => key === one.key)
    return line ? [{ line, min: one.min, max: one.max }] : []
  })
  const between = (min: number | null, max?: number) => ({
    ...(min !== null && { min }),
    ...(max !== undefined && { max })
  })
  const numbers = (isOfHeader: boolean): Record<string, { min?: number; max?: number }> =>
    Object.fromEntries(
      parts.flatMap(({ line: { number, ids }, min, max }) =>
        number &&
        ids.length === 0 &&
        // Without either there is nothing to ask of it.
        (min !== null || max !== undefined) &&
        number.startsWith('map_') === isOfHeader
          ? [[number, between(min, max)]]
          : []
      )
    )
  const { rune_sockets: sockets } = shown?.filters ?? {}
  const equipment = { ...(sockets && { rune_sockets: sockets }), ...numbers(false) }
  const header = numbers(true)
  const groups = parts.flatMap(({ line: { ids, isLess }, min, max }): readonly TradeStatGroup[] =>
    ids.length === 0
      ? []
      : [
          {
            type: 'count',
            value: { min: 1 },
            filters: ids.map((id) => ({
              id,
              ...((min !== null || max !== undefined) && {
                value: isLess
                  ? between(max === undefined ? null : -max, min === null ? undefined : -min)
                  : between(min, max)
              })
            }))
          }
        ]
  )
  const like = parts.map(({ line, min }): LikePart => ({
    keys: keysOf(line),
    value: Math.max(0, min ?? 0),
    worth: 1
  }))
  const has = (key: string): boolean => chosen.some((one) => one.key === key)
  // The others may be without what the base of this one gives, and nothing in the search says so.
  const isLeftOut = ({ key, isImplicit, says }: Adjustable['lines'][number]): boolean =>
    isImplicit === true &&
    query.name === undefined &&
    says.some((line) => resistanceIn(line) > 0) &&
    !has(key) &&
    !has('resistance')
  const unsaid = lines.flatMap((line) =>
    (line.isUnread && !has(line.key)) || isLeftOut(line) ? line.says : []
  )
  const inSearch = new Set(
    parts.flatMap(({ line }) => (line.isImplicit || line.number === 'resistance' ? line.says : []))
  )
  // Before, no search asked for what a base gives.
  const apart = of.apart?.filter((one) => one.is !== 'line' || !inSearch.has(one.text))
  const isUnread = of.isUnread === true || unsaid.length > 0
  return {
    byBase: false,
    isOwn: of.isOwn,
    blind: isUnread,
    ...(isUnread && { isUnread: true }),
    ...(apart && { apart }),
    ...(unsaid.length > 0 && { unsaid }),
    ...(of.mayBeUnknown && { mayBeUnknown: true }),
    like,
    query: {
      ...query,
      stats: [...query.stats.filter(isOfItself), ...groups],
      filters: {
        ...filters,
        ...(Object.keys(equipment).length > 0 && { equipment_filters: { filters: equipment } }),
        ...(Object.keys(header).length > 0 && { map_filters: { filters: header } })
      }
    }
  }
}
