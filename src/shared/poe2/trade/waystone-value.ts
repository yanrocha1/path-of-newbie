import type { SearchStep } from './asked-groups'
import { leastGiven } from './asked-lines'
import type { ItemLines } from './copied-lines'
import type { Likeness } from './likeness'
import { lineWorth } from './line-worth'
import type { TradeQuery } from './trade-link'
import { readLine } from './trade-stats'
import { HEADER_NAMES, headerOf, type HeaderName, type HeaderNumbers } from './waystone-header'

/** Of a waystone, what makes the map give more. The rest only makes it harder, and nobody pays for that. */
const GIVES_MORE = /(?: found in |experience gain|number of (?:magic|rare) )/
const isPaidFor = (line: string): boolean =>
  GIVES_MORE.test(readLine(line).shape) && headerOf(line) === null

/** Of a tablet, what people buy it for: the rest is no reason to find none like it. */
const TABLET_PAYS = 2
export const isPaidForInTablet = (line: string): boolean => {
  const { shape } = readLine(line)
  return / in map\b/.test(shape) && lineWorth(shape, 1) >= TABLET_PAYS
}
/** Which lines of what changes a map make its price. */
export const paidLines = ({ itemClass, mods }: ItemLines): readonly string[] =>
  itemClass === 'Waystones'
    ? mods.filter(isPaidFor)
    : itemClass === 'Tablet'
      ? mods.filter(isPaidForInTablet)
      : mods

/** As much as the best line. */
const WORTH = 3
/** With all five asked for at once, almost no other waystone comes. */
const MOST_ASKED = 3

/** The strongest first: the bigger number is what the map gives more of, and nothing else in the item says
 *  what people pay for. The chance of more waystones comes last: it is big in nearly all of them. */
const strongestFirst = (header: HeaderNumbers): readonly (readonly [HeaderName, number])[] =>
  HEADER_NAMES.flatMap((name) => {
    const value = header[name] ?? 0
    // Fewer lines leave more revives: nobody pays for them.
    return value > 0 && name !== 'map_revives' ? [[name, value] as const] : []
  }).toSorted(([one, a], [other, b]) => Number(one === LAST) - Number(other === LAST) || b - a)
const LAST: HeaderName = 'map_bonus'

/** The numbers above its lines: the strongest are asked for, and without the weakest of those when nothing
 *  came. All of them stay in `like`, so one for sale with less of any is still taken for a worse one. */
export function headerSearch(
  { header }: ItemLines,
  step: SearchStep,
  share: number
): {
  readonly filters: Pick<TradeQuery['filters'], 'map_filters'>
  readonly like: Likeness
} {
  const given = strongestFirst(header)
  const strongest = given.slice(0, MOST_ASKED)
  const asked = step === 'looser' && strongest.length > 1 ? strongest.slice(0, -1) : strongest
  const least = asked.map(([name, value]) => [
    name,
    { min: leastGiven({ value, top: 0, topFrom: 0 }, share) }
  ])
  return {
    filters: asked.length > 0 ? { map_filters: { filters: Object.fromEntries(least) } } : {},
    like: given.map(([name, value]) => ({ keys: [name], value, worth: WORTH }))
  }
}

/** A line the site has no name for, in any language, may be one that makes the map give more. */
export const hasUnknownLine = ({ mods }: ItemLines, isKnown: (line: string) => boolean): boolean =>
  mods.some((line) => !line.endsWith('.') && headerOf(line) === null && !isKnown(line))
