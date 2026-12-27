import { leastGiven } from './asked-lines'
import type { ItemLines } from './copied-lines'
import type { Likeness } from './likeness'
import type { TradeQuery } from './trade-link'
import { readLine } from './trade-stats'
import { HEADER_NAMES, headerOf } from './waystone-header'

/** Of a waystone, what makes the map give more. The rest only makes it harder, and nobody pays for that. */
const GIVES_MORE = /(?: found in |experience gain|number of (?:magic|rare) )/
export const isPaidFor = (line: string): boolean =>
  GIVES_MORE.test(readLine(line).shape) && headerOf(line) === null

/** As much as the best line. */
const WORTH = 3
/** Fewer lines leave more of these: nobody pays for them. */
const PAID_FOR = HEADER_NAMES.filter((name) => name !== 'map_revives')

/** The numbers above its lines, asked for as the lines are. */
export function headerSearch(
  { header }: ItemLines,
  share: number
): {
  readonly filters: Pick<TradeQuery['filters'], 'map_filters'>
  readonly like: Likeness
} {
  const given = PAID_FOR.flatMap((name) => {
    const value = header[name] ?? 0
    return value > 0 ? [{ name, value }] : []
  })
  const least = given.map(({ name, value }) => [
    name,
    { min: leastGiven({ value, top: 0, topFrom: 0 }, share) }
  ])
  return {
    filters: given.length > 0 ? { map_filters: { filters: Object.fromEntries(least) } } : {},
    like: given.map(({ name, value }) => ({ keys: [name], value, worth: WORTH }))
  }
}
