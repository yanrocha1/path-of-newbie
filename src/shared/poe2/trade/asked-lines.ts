import type { CopiedKind } from '../copied-item/item-text'
import { PIECES } from '../trade-tools/pieces'
import type { Asked } from './asked-groups'
import { isRelic, type ItemLines } from './copied-lines'
import type { LikePart } from './likeness'
import { rollOfLine } from './line-rolls'
import { isOfAllTheMap } from './line-importance-unworn'
import { lineImportance, type LinePiece } from './line-importance'
import { isInDefences } from './line-worth'
import { withoutRange } from './not-compared'
import { likeNameOnSite, readLine, relicShape, type TradeStats } from './trade-stats'

/** Each of these levels is another price. */
export const SKILL_LEVELS = /^# to level of all /
/** The game only gives it in steps of five. */
const MOVEMENT = /^#% increased movement speed$/
const MOVEMENT_STEP = 5
const SMALL = 10

/** Any base of these answers for a finished piece. Of the others the base makes what the item is. */
export const CATEGORIES: ReadonlyMap<string, string> = new Map(
  Object.values(PIECES)
    .filter(([, kind]) => !['jewel', 'lifeFlask', 'manaFlask'].includes(kind))
    .map(([category, kind]) => [kind, category])
)
export const ARMOUR: ReadonlySet<CopiedKind | null> = new Set<CopiedKind>([
  'body',
  'helmet',
  'gloves',
  'boots',
  'shield',
  'buckler',
  'focus'
])
/** What changes the piece itself has another name on the site: the defences of armour, and the damage, the
 *  speed and the accuracy of a weapon. */
const hasLocal = (kind: CopiedKind | null, shape: string): boolean =>
  (ARMOUR.has(kind) && isInDefences(shape)) ||
  (CATEGORIES.get(kind ?? '') ?? '').startsWith('weapon.')

/** Rounded down, a small whole number would lose a whole step: 3 would ask for 2. */
function leastOf(value: number, share: number): number {
  if (!Number.isInteger(value)) {
    // Of a tenth or less, one digit would ask for nothing.
    const digits = value < 1 ? 100 : 10
    return Math.max(1 / digits, Math.floor(value * share * digits) / digits)
  }
  return value < SMALL ? Math.round(value * share) : Math.floor(value * share)
}

/** One mod as the item has it: what it gives in all, how much of that is at its best, and the least that
 *  would still be. */
export type Given = {
  readonly value: number
  readonly top: number
  readonly topFrom: number
  /** The least to ask of what is at its best. */
  readonly topAsks: number
}
export const NOTHING_GIVEN: Given = { value: 0, top: 0, topFrom: 0, topAsks: 0 }

export function withLine(
  before: Given | undefined,
  line: string,
  value: number,
  kind: LinePiece | null
): Given {
  const { value: sum, top, topFrom, topAsks } = before ?? NOTHING_GIVEN
  const roll = rollOfLine(line, kind)
  if (!roll?.isTop) {
    return { value: sum + value, top, topFrom, topAsks }
  }
  const part = value / valueOf(line)
  return {
    value: sum + value,
    top: top + value,
    topFrom: topFrom + part * roll.topFrom,
    topAsks: topAsks + part * roll.asks
  }
}

/** What is at its best is asked for whole, until too few came: then a little less of it still says more than
 *  letting the line go. */
export function leastGiven({ value, top, topAsks }: Given, share: number, isLoose = false): number {
  if (isLoose) {
    return leastOf(value, share)
  }
  const best = share < 1 ? topAsks : top
  const least = value > top ? best + leastOf(value - top, share) : best
  return Math.floor(least * 100 + 1e-6) / 100
}

/** Most of what it gives is at its best. */
export const isAtBest = ({ value, top }: Given): boolean => top > value / 2

export const likeOf = (
  given: Given,
  worth: number,
  keys: readonly string[],
  says: readonly string[]
): LikePart => ({
  keys,
  worth,
  value: given.value,
  says: says.map(withoutRange),
  ...(isAtBest(given) && { topFrom: given.topFrom })
})

function valueOf(line: string): number {
  const { numbers } = readLine(line)
  return numbers.reduce((sum, one) => sum + one, 0) / (numbers.length || 1)
}

/** The site has it as any other chance. */
const ALWAYS = /^always /

/** As the site writes it, when it is there. */
export function nameOnSite(
  shape: string,
  { kind, itemClass = '' }: Pick<ItemLines, 'kind'> & Partial<Pick<ItemLines, 'itemClass'>>,
  stats: TradeStats
): string | null {
  if (isRelic({ itemClass })) {
    return stats.has(relicShape(shape)) ? relicShape(shape) : null
  }
  const local = `${shape} (local)`
  if (hasLocal(kind, shape) && stats.has(local)) {
    return local
  }
  const inFull = shape.replace(ALWAYS, '#% chance to ')
  return [shape, inFull].find((one) => stats.has(one)) ?? likeNameOnSite(shape, stats)
}

/** In the words of the line weights. */
const PIECE_OF: Readonly<Record<string, LinePiece>> = { Tablet: 'tablet', Waystones: 'waystone' }
export const pieceOf = (item: ItemLines): LinePiece | null =>
  PIECE_OF[item.itemClass] ?? (isRelic(item) ? 'relic' : item.kind)

export type AskedLines = {
  readonly asked: readonly Asked[]
  /** What the search cannot ask for, as a number below zero, and what is for sale may still have. */
  readonly compared: readonly LikePart[]
  /** Those the site has no name for: they are never asked for. */
  readonly unsaid: readonly string[]
  readonly blind: boolean
}

type SameLines = { readonly given: Given; readonly says: readonly string[]; readonly tier?: number }

/** Each mod once. The site has one number for each name, so two lines of the same mod are added up. */
export function askedOf(
  lines: readonly string[],
  item: ItemLines,
  stats: TradeStats,
  share: number,
  isLoose = false
): AskedLines {
  const { tiers, fracturedLines } = item
  const values = new Map<string, SameLines>()
  for (const line of lines) {
    const { shape } = readLine(line)
    const { given, says = [], tier: other } = values.get(shape) ?? {}
    const tier = Math.min(tiers.get(line) ?? Infinity, other ?? Infinity)
    values.set(shape, {
      given: withLine(given, line, valueOf(line), pieceOf(item)),
      says: [...says, line],
      ...(tier < Infinity && { tier })
    })
  }
  const asked: Asked[] = []
  const compared: LikePart[] = []
  const unsaid: string[] = []
  for (const [shape, { given, says, tier }] of values) {
    const { value } = given
    const found = nameOnSite(shape, item, stats) ?? ''
    const ids = stats.get(found)
    const isFractured = says.some((line) => fracturedLines.has(line))
    const { worth, isSpecial, weak, pays } = lineImportance({
      shape: found || shape,
      kind: pieceOf(item),
      value,
      ...(tier !== undefined && { tier }),
      isFractured
    })
    const like = {
      ...likeOf(given, worth, [shape, ...(ids ?? [])], says),
      ...(weak && { weak }),
      ...(isFractured && { isFractured })
    }
    const less = shape.includes('% reduced ')
      ? stats.get(nameOnSite(shape.replace('% reduced ', '% increased '), item, stats) ?? '')
      : undefined
    const isPlain = !shape.includes('#') || (ids !== undefined && !found.includes('#'))
    if (ids && (isPlain || value > 0)) {
      const min = SKILL_LEVELS.test(shape)
        ? value
        : MOVEMENT.test(shape)
          ? Math.floor(value / MOVEMENT_STEP) * MOVEMENT_STEP
          : leastGiven(given, share, isLoose)
      asked.push({
        worth,
        isSpecial,
        ...(weak && { weak }),
        isIdle: pays === 'never',
        filters: ids.map((id) => (isPlain ? { id } : { id, value: { min } })),
        isTop: isAtBest(given),
        ...(isOfAllTheMap(found) && { isOfAll: true }),
        like
      })
    } else if (less && value > 0) {
      // The site has what is reduced as an increase below zero.
      asked.push({
        worth,
        isSpecial,
        ...(weak && { weak }),
        isIdle: pays === 'never',
        filters: less.map((id) => ({ id, value: { max: -leastGiven(given, share, isLoose) } })),
        isTop: isAtBest(given),
        like: { ...like, keys: [shape] }
      })
    } else if (ids) {
      compared.push({ ...like, value: 0 })
    } else {
      // A whole sentence is of the game, on how to use the item.
      const missing = says.filter((line) => !line.endsWith('.') || tiers.has(line))
      if (missing.length > 0) {
        // What is for sale still says it, in the same words.
        compared.push(likeOf(given, worth, [shape], missing))
        unsaid.push(...missing.map(withoutRange))
      }
    }
  }
  // What is not plain always has mods: without one, part of its text is missing.
  const isBare = !item.mods.some((line) => nameOnSite(readLine(line).shape, item, stats))
  return { asked, compared, unsaid, blind: isBare || unsaid.length > 0 }
}
