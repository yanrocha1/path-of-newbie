import type { ShownBySite } from './ad-values'
import type { Likeness } from './likeness'
import { withoutRange } from './not-compared'

export type Shown = {
  readonly least: Readonly<Record<string, { min: number }>>
  readonly like: Likeness
}

/** A number the piece shows. */
export function shownOf(
  /** What made it so. */
  says: readonly string[],
  numbers: readonly (readonly [name: ShownBySite, value: number])[],
  worth: number,
  share: number
): Shown {
  const all = numbers.filter(([, value]) => value > 0)
  return {
    least: Object.fromEntries(
      all.map(([name, value]) => [name, { min: Math.max(1, Math.floor(value * share)) }])
    ),
    like: all.map(([name, value]) => ({
      keys: [name],
      value,
      worth: worth / all.length,
      // With more than one number, the lines are told by the first.
      ...(name === all[0]![0] && { says: says.map(withoutRange) })
    }))
  }
}
