import type { FilterStep } from '../../../shared/poe2/session-help/filter-steps'
import { actOf } from '../../../shared/poe2/leveling/act-levels'

/** From when each step is worth it: both the act and the level, for who runs ahead of either. */
const FROM: readonly { readonly step: FilterStep; readonly act: number; readonly level: number }[] =
  [
    { step: 1, act: 3, level: 28 },
    { step: 2, act: 5, level: 50 },
    { step: 3, act: 7, level: 60 },
    { step: 4, act: 7, level: 75 },
    { step: 5, act: 7, level: 85 }
  ]
/** Nobody gets here in the campaign, whatever the log missed. */
const SURELY_IN_MAPS = 72

/** The step of this moment of the game. Null without a level: then nothing is suggested. */
export function stepOfMoment(level: number | null, act: number | null): FilterStep | null {
  if (level === null) {
    return null
  }
  const reached = level >= SURELY_IN_MAPS ? 7 : (act ?? actOf(level))
  return FROM.findLast((one) => reached >= one.act && level >= one.level)?.step ?? 0
}
