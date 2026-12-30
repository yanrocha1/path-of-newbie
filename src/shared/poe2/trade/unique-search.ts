import { MECHANIC_NAMES, MECHANICS } from '../trade-tools/pieces'
import { SEARCHED_UNWORN, type ItemLines } from './copied-lines'
import { lineWorth } from './line-worth'
import type { TradeQuery } from './trade-link'
import { withoutRange } from './not-compared'
import { readLine, tabletShape, type TradeStats } from './trade-stats'
import { uniqueKey, type UniqueMod, type UniqueRolls } from './unique-rolls'
import { allOf, bestOf, LEAST, stepOf, type Asked, type SearchStep } from './asked-groups'
import { askedOf, nameOnSite, SKILL_LEVELS } from './asked-lines'
import { offersLike, usesLeft } from './base-search'
import { moreSockets, type ValueSearch } from './value-search'

/** How far below its own number the item still finds others, as a part of all that the mod may vary. */
const NEAR: Readonly<Record<SearchStep, number>> = {
  usual: 0.25,
  wider: 0.4,
  looser: 0.5,
  tighter: 0
}
const MOST_MODS = 4
const WITH_RUNES = /^Rune(?:mastered|forged) /

/** From here up it is at its best, or close to it. */
const NEAR_BEST = 0.8
const topOf = ({ low, high }: UniqueMod['rolls'][number]): number => low + (high - low) * NEAR_BEST
const rollAt = (value: number, { rolls }: UniqueMod): UniqueMod['rolls'][number] | undefined =>
  rolls
    .filter(({ low, high }) => low <= value && value <= high)
    .toSorted((a, b) => a.high - a.low - (b.high - b.low))[0]

/** A number no form of the unique may have, as of an older version, is asked for as it is: how far that
 *  one varied is not known. */
function leastOf(value: number, mod: UniqueMod, near: number, isLoose: boolean): number {
  const of = rollAt(value, mod)
  // The best there is has its own price, and nothing below it is like it.
  if (!of || (value >= topOf(of) && !isLoose)) {
    return value
  }
  const least = Math.max(of.low, value - (of.high - of.low) * near)
  // Some go from below zero to above it, and at zero or less anything would answer.
  return Number.isInteger(value)
    ? Math.max(1, Math.round(least))
    : Math.max(0.01, Math.floor(least * 100 + 1e-6) / 100)
}

/** The game in Portuguese has another name for the base, and what a tablet does to a map tells which it is. */
function tabletBase({ implicits }: ItemLines, stats: TradeStats): string | null {
  const ids = implicits.flatMap((line) => stats.get(tabletShape(line)) ?? [])
  const name = MECHANIC_NAMES.find((one) => ids.includes(MECHANICS[one]))
  return name ? `${name[0]!.toUpperCase()}${name.slice(1)} Tablet` : null
}

/** How its numbers vary is not known, so its name and its uses are all there is to go by. */
const unwornByName = (
  item: ItemLines,
  name: string,
  type: string,
  stats: TradeStats
): ValueSearch => ({
  byBase: false,
  blind: true,
  isPartial: true,
  isOwn: false,
  mayBeUnknown: true,
  query: {
    status: { option: 'securable' },
    name,
    type,
    stats: usesLeft(item, stats),
    filters: {
      type_filters: { filters: { rarity: { option: 'unique' } } },
      ...offersLike(item)
    }
  }
})

/** Made of lines drawn by lot, it is not in the list of what varies: those lines are all of its price. Null
 *  when the site has none of them. */
function byItsLines(
  item: ItemLines,
  name: string,
  type: string,
  stats: TradeStats
): ValueSearch | null {
  const linesBy = (step: SearchStep) => askedOf(item.mods, item, stats, LEAST[step].mod)
  const { asked, compared, unsaid, blind } = linesBy('usual')
  if (asked.length === 0) {
    return null
  }
  const queryBy = (step: SearchStep): TradeQuery => ({
    status: { option: 'securable' },
    name,
    type,
    stats: stepOf(bestOf(linesBy(step).asked, MOST_MODS, 0), step, { hasMore: true }),
    filters: { type_filters: { filters: { rarity: { option: 'unique' } } }, ...offersLike(item) }
  })
  return {
    byBase: false,
    blind,
    ...(blind && { isUnread: true }),
    unsaid,
    isOwn: true,
    mayBeUnknown: true,
    like: [...asked.flatMap(({ like }) => like ?? []), ...compared],
    query: queryBy('usual'),
    wider: queryBy('wider'),
    closer: { looser: queryBy('looser'), tighter: queryBy('tighter') }
  }
}

/** The search for the same unique with numbers like these. Null when nothing in it is known to vary, or
 *  what varies is not on the site's list: then its name is all there is to go by. */
export function uniqueSearch(
  item: ItemLines,
  stats: TradeStats,
  uniques: UniqueRolls,
  /** One of its lines was not understood: the average of its name could be of worse ones. */
  isUnread = false
): ValueSearch | null {
  const { name, mods } = item
  const base = item.base ?? tabletBase(item, stats)
  if (name === null || base === null) {
    return null
  }
  if (SEARCHED_UNWORN.includes(item.itemClass)) {
    return unwornByName(item, name, base, stats)
  }
  // Made again with runes it has the same mods, but another base and another price.
  const known =
    uniques.get(uniqueKey(name, base)) ?? uniques.get(uniqueKey(name, base.replace(WITH_RUNES, '')))
  if (!known) {
    return item.kind === 'jewel' ? byItsLines(item, name, base, stats) : null
  }
  const values = new Map<string, number>()
  const lines = new Map<string, readonly string[]>()
  for (const line of mods) {
    const { shape, numbers } = readLine(line)
    const value = numbers.reduce((sum, one) => sum + one, 0) / (numbers.length || 1)
    values.set(shape, (values.get(shape) ?? 0) + value)
    lines.set(shape, [...(lines.get(shape) ?? []), withoutRange(line)])
  }
  let blind = false
  const isAnotherState =
    item.corrupted || item.mirrored || item.sanctified || Object.keys(moreSockets(item)).length > 0
  const askedBy = (step: SearchStep) =>
    [...known].flatMap(([shape, mod]): readonly (Asked & { isForm: boolean })[] => {
      const value = values.get(shape)
      if (value === undefined) {
        blind ||= !mod.optional
        return []
      }
      const found = nameOnSite(shape, item, stats)
      const isPlain = !shape.includes('#')
      // The site looks for a value of at least so much, which says nothing of one below zero.
      if (!found || (value <= 0 && !isPlain)) {
        blind ||= !found && !stats.has(shape.replace('% reduced ', '% increased '))
        return []
      }
      const min = SKILL_LEVELS.test(shape)
        ? value
        : leastOf(value, mod, NEAR[step], step === 'wider')
      const filters = stats.get(found)!.map((id) => (isPlain ? { id } : { id, value: { min } }))
      const of = isPlain ? undefined : rollAt(value, mod)
      const isTop = of !== undefined && of.high > of.low && value >= topOf(of)
      const worth = lineWorth(found, value)
      const like = {
        keys: [shape, ...stats.get(found)!],
        value: isPlain ? 0 : value,
        worth,
        says: lines.get(shape) ?? [],
        ...(isTop && { topFrom: Math.min(value, topOf(of)) })
      }
      return [{ worth, filters, isTop, like, isForm: mod.optional }]
    })
  // Its name alone says what it is worth, unless the average of the name mixes it with others.
  if (askedBy('usual').length === 0 && !isAnotherState && !isUnread) {
    return null
  }
  const queryBy = (step: SearchStep): TradeQuery => {
    const asked = askedBy(step)
    // Which form of the unique it is comes before how good its numbers are.
    const forms = asked.filter(({ isForm }) => isForm)
    const others = asked.filter(({ isForm }) => !isForm)
    const room = Math.max(1, MOST_MODS - forms.length)
    const sockets = moreSockets(item)
    return {
      status: { option: 'securable' },
      name,
      type: base,
      stats: [
        ...allOf(bestOf(forms, MOST_MODS, 0)),
        ...stepOf(bestOf(others, room, 0), step, { hasMore: forms.length > 0 })
      ],
      filters: {
        type_filters: { filters: { rarity: { option: 'unique' } } },
        ...(sockets.rune_sockets && { equipment_filters: { filters: sockets } }),
        ...offersLike(item)
      }
    }
  }
  return {
    byBase: false,
    blind,
    ...((blind || isUnread) && { isUnread: true }),
    isOwn: false,
    like: bestOf(askedBy('usual'), Infinity, 0).flatMap(({ like }) => like ?? []),
    query: queryBy('usual'),
    wider: queryBy('wider'),
    closer: { looser: queryBy('looser'), tighter: queryBy('tighter') }
  }
}
