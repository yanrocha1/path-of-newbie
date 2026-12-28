import type { CopiedKind } from '../copied-item/item-text'
import { PIECES } from '../trade-tools/pieces'
import type { Asked } from './asked-groups'
import { isRelic, type ItemLines } from './copied-lines'
import type { LikePart } from './likeness'
import { rollOfLine } from './line-rolls'
import { lineWorth } from './line-worth'
import { readLine, relicShape, type TradeStats } from './trade-stats'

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
/** Their own armour, evasion, speed and accuracy have another name on the site. */
const hasLocal = (kind: CopiedKind | null): boolean =>
  ARMOUR.has(kind) || (CATEGORIES.get(kind ?? '') ?? '').startsWith('weapon.')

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
export type Given = { readonly value: number; readonly top: number; readonly topFrom: number }
export const NOTHING_GIVEN: Given = { value: 0, top: 0, topFrom: 0 }

export function withLine(before: Given | undefined, line: string, value: number): Given {
  const { value: sum, top, topFrom } = before ?? NOTHING_GIVEN
  const roll = rollOfLine(line)
  const of = roll?.isTop ? { top: value, from: (value / valueOf(line)) * roll.topFrom } : null
  return { value: sum + value, top: top + (of?.top ?? 0), topFrom: topFrom + (of?.from ?? 0) }
}

/** What is at its best is asked for whole. */
export function leastGiven({ value, top }: Given, share: number): number {
  const least = value > top ? top + leastOf(value - top, share) : top
  return Math.floor(least * 100 + 1e-6) / 100
}

/** Most of what it gives is at its best. */
export const isAtBest = ({ value, top }: Given): boolean => top > value / 2

export const likeOf = (given: Given, worth: number, keys: readonly string[]): LikePart => ({
  keys,
  worth,
  value: given.value,
  ...(isAtBest(given) && { topFrom: given.topFrom })
})

function valueOf(line: string): number {
  const { numbers } = readLine(line)
  return numbers.reduce((sum, one) => sum + one, 0) / (numbers.length || 1)
}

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
  return hasLocal(kind) && stats.has(local) ? local : stats.has(shape) ? shape : null
}

/** Each mod once. The site has one number for each name, so two lines of the same mod are added up. */
export function askedOf(
  lines: readonly string[],
  item: ItemLines,
  stats: TradeStats,
  share: number
): { readonly asked: readonly Asked[]; readonly blind: boolean } {
  const values = new Map<string, Given>()
  let blind = false
  const plain: Asked[] = []
  for (const line of lines) {
    const { shape, numbers } = readLine(line)
    if (numbers.length === 0) {
      const ids = stats.get(nameOnSite(shape, item, stats) ?? '')
      // A whole sentence is of the game, on how to use the item.
      blind ||= !ids && !line.endsWith('.')
      if (ids) {
        const worth = lineWorth(shape, 0)
        const like = { keys: [shape, ...ids], worth, value: 0 }
        plain.push({ worth, filters: ids.map((id) => ({ id })), like })
      }
      continue
    }
    values.set(shape, withLine(values.get(shape), line, valueOf(line)))
  }
  // What is not plain always has mods: without one, part of its text is missing.
  blind ||= !item.mods.some((line) => nameOnSite(readLine(line).shape, item, stats))
  const asked = [...values].flatMap(([shape, given]) => {
    const { value } = given
    const found = nameOnSite(shape, item, stats) ?? ''
    const ids = stats.get(found)
    // The site looks for a value of at least so much, which says nothing of one below zero.
    if (!ids || value <= 0) {
      // The site has what is reduced as an increase below zero.
      blind ||= !ids && !stats.has(shape.replace('% reduced ', '% increased '))
      return []
    }
    const min = SKILL_LEVELS.test(shape)
      ? value
      : MOVEMENT.test(shape)
        ? Math.floor(value / MOVEMENT_STEP) * MOVEMENT_STEP
        : leastGiven(given, share)
    const worth = lineWorth(found, value)
    return [
      {
        worth,
        filters: ids.map((id) => ({ id, value: { min } })),
        isTop: isAtBest(given),
        like: likeOf(given, worth, [shape, ...ids])
      }
    ]
  })
  return { asked: [...asked, ...plain], blind }
}
