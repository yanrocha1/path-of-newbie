// The search made again with the lines the person chose. It starts from the app's own search of the item, so
// what it is and its state stay the same, and only what is asked of it changes.
import type { Adjustable, AdjustChosen } from './adjust-lines'
import type { LikePart } from './likeness'
import type { TradeStatGroup } from './trade-link'
import { USES_LEFT } from './unsure-filters'
import type { ValueSearch } from './value-search'

const MOST = 1_000_000

/** Which tablet it is and how many uses are left: no line of it. */
const isOfItself = ({ type, filters }: TradeStatGroup): boolean =>
  type === 'and' || filters.some(({ id }) => id === USES_LEFT)

/** The choice as the screen sent it, against the lines of this very item. Null when it is not of it, or asks
 *  for nothing. */
export function chosenOf({ lines }: Adjustable, raw: unknown): readonly AdjustChosen[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > lines.length) {
    return null
  }
  const wanted = new Map<unknown, unknown>(raw.map((one) => [one?.key, one?.min]))
  const chosen = lines
    .filter(({ key, cannot }) => wanted.has(key) && !cannot)
    .map(({ key, says, number, value }) => {
      const min = (value === null ? null : wanted.get(key)) as number | null
      return {
        key,
        says,
        min,
        ...(number && { number }),
        ...(min !== null && value !== null && min > value && ({ isAbove: true } as const))
      }
    })
  const isWhole = chosen.every(
    ({ min }) => min === null || (Number.isFinite(min) && min > 0 && min <= MOST)
  )
  return isWhole && chosen.length === raw.length && wanted.size === raw.length ? chosen : null
}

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
    return line ? [{ line, min: one.min }] : []
  })
  const numbers = (isOfHeader: boolean): Record<string, { min: number }> =>
    Object.fromEntries(
      parts.flatMap(({ line: { number, ids }, min }) =>
        number && ids.length === 0 && min !== null && number.startsWith('map_') === isOfHeader
          ? [[number, { min }]]
          : []
      )
    )
  const { rune_sockets: sockets } = shown?.filters ?? {}
  const equipment = { ...(sockets && { rune_sockets: sockets }), ...numbers(false) }
  const header = numbers(true)
  const groups = parts.flatMap(({ line: { ids, isLess }, min }): readonly TradeStatGroup[] =>
    ids.length === 0
      ? []
      : [
          {
            type: 'count',
            value: { min: 1 },
            filters: ids.map((id) => ({
              id,
              ...(min !== null && { value: isLess ? { max: -min } : { min } })
            }))
          }
        ]
  )
  const like = parts.map(({ line: { ids, number, isLess, key }, min }): LikePart => ({
    keys: [
      ...(number && ids.length === 0 ? [number] : []),
      ...(isLess ? [] : ids),
      ...(number ? [] : [key.replace(/^line /, '')])
    ],
    value: min ?? 0,
    worth: 1
  }))
  const unsaid = lines.flatMap(({ isUnread, says }) => (isUnread ? says : []))
  const isUnread = of.isUnread === true || unsaid.length > 0
  return {
    byBase: false,
    isOwn: of.isOwn,
    blind: isUnread,
    ...(isUnread && { isUnread: true }),
    ...(of.apart && { apart: of.apart }),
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
