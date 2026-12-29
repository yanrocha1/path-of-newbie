import type { LinePiece } from './line-importance'
import { bestStep } from './line-importance'
import { readLine } from './trade-stats'

/** From here up in its range, a line is what makes the price. */
const NEAR_BEST = 0.8
const NEARLY_WHOLE = 0.95

export type LineRoll = {
  /** At the best the game gives, or close to it. */
  readonly isTop: boolean
  /** The least that is still so. */
  readonly topFrom: number
  /** The least to ask of others: of a step as narrow as those of most mods, anything in it is the same. */
  readonly asks: number
}

/** From its least to its best, a step goes no further than this. */
const NARROW = 0.8

/** Goes by what the game may give and never by the range written beside the number, that only a copy with the
 *  details has: both copies ask for the same. Null when nothing is known of the line. */
export function rollOfLine(line: string, kind: LinePiece | null): LineRoll | null {
  const { shape, numbers } = readLine(line)
  const [low, high] = bestStep(shape, kind) ?? []
  if (low === undefined || high === undefined || numbers.length === 0) {
    return null
  }
  const value = Math.abs(numbers.reduce((sum, one) => sum + one, 0) / numbers.length)
  if (low > 0 && low >= high * NARROW) {
    return { isTop: value >= low, topFrom: Math.min(value, low), asks: Math.min(value, low) }
  }
  const topFrom = low + (high - low) * NEAR_BEST
  const least = Math.min(value, topFrom)
  return { isTop: value >= topFrom, topFrom: least, asks: Math.max(least, value * NEARLY_WHOLE) }
}
