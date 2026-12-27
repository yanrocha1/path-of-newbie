import type { ShownBySite } from './ad-values'
import type { Likeness } from './likeness'
import { rollOfLine } from './line-rolls'
import { readLine } from './trade-stats'

/** The site rounds what it compares; asked for whole, the very same piece could be left out. */
const NEARLY_WHOLE = 0.98

/** Whether all that made a number of the piece what it is came at its best. */
export function areAtBest(lines: readonly string[], isOf: (shape: string) => boolean): boolean {
  const own = lines.filter((line) => isOf(readLine(line).shape))
  return own.length > 0 && own.every((line) => rollOfLine(line)?.isTop)
}

export type Shown = {
  readonly least: Readonly<Record<string, { min: number }>>
  readonly like: Likeness
}

/** A number the piece shows, asked for nearly whole when what made it is at its best. */
export function shownOf(
  numbers: readonly (readonly [name: ShownBySite, value: number])[],
  worth: number,
  share: number,
  isTop: boolean
): Shown {
  const all = numbers.filter(([, value]) => value > 0)
  const part = isTop ? Math.max(share, NEARLY_WHOLE) : share
  return {
    least: Object.fromEntries(
      all.map(([name, value]) => [name, { min: Math.max(1, Math.floor(value * part)) }])
    ),
    like: all.map(([name, value]) => ({
      keys: [name],
      value,
      worth: worth / all.length,
      ...(isTop && { topFrom: value * NEARLY_WHOLE })
    }))
  }
}
