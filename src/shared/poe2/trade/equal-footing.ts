import type { ItemLines } from './copied-lines'
import { isInDefences } from './line-worth'
import { readLine } from './trade-stats'

/** The site compares every item as if it had this much quality. */
const FULL_QUALITY = 20

const mean = (numbers: readonly number[]): number =>
  numbers.reduce((sum, one) => sum + one, 0) / (numbers.length || 1)

const isIncrease = (shape: string): boolean => shape.startsWith('#% increased ')
const sumOf = (lines: readonly string[], isWanted: (shape: string) => boolean): number =>
  lines
    .map(readLine)
    .filter(({ shape }) => isWanted(shape))
    .reduce((sum, { numbers }) => sum + mean(numbers), 0)

/** What the number would be with full quality and without what the runes added to it. */
function fairShare(
  { mods, runes, quality }: ItemLines,
  isWanted: (shape: string) => boolean
): number {
  const own = 100 + sumOf(mods, (shape) => isIncrease(shape) && isWanted(shape))
  const added = sumOf(runes, (shape) => isIncrease(shape) && isWanted(shape))
  const better = (100 + Math.max(FULL_QUALITY, quality)) / (100 + quality)
  return better * (own / (own + added))
}

const isPhysical = (shape: string): boolean => shape === '#% increased physical damage'
const addedDamage = /^adds # to # (?:fire|cold|lightning|chaos) damage$/

/** The damage and the defences of an item as the site compares them. */
export function onEqualFooting(item: ItemLines): {
  readonly physical: number
  readonly whole: number
  readonly defences: ItemLines['defences']
} {
  const { physicalPerSecond, damagePerSecond, attacksPerSecond, runes, defences } = item
  const physical = physicalPerSecond * fairShare(item, isPhysical)
  const ofRunes = sumOf(runes, (shape) => addedDamage.test(shape)) * attacksPerSecond
  const others = Math.max(0, (damagePerSecond ?? 0) - physicalPerSecond - ofRunes)
  const fair = fairShare(item, isInDefences)
  return {
    physical,
    whole: physical + others,
    defences: { ar: defences.ar * fair, ev: defences.ev * fair, es: defences.es * fair }
  }
}
