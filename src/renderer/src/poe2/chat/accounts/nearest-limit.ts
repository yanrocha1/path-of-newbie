import {
  POE2_LIMIT_WINDOWS,
  type Poe2AccountLimits,
  type Poe2LimitName
} from '../../../../../shared/poe2/accounts'
import { usedOf } from '../../settings/accounts/limit-words'

export type LimitLevel = 'usual' | 'attention' | 'alert'

export function limitLevel(usedPercent: number | null): LimitLevel {
  if (usedPercent === null || usedPercent < 75) {
    return 'usual'
  }
  return usedPercent < 90 ? 'attention' : 'alert'
}

/** The limit that ends first. Null when the AI told none: unknown is never shown as zero. One
 *  that already started over tells nothing of now either, as in the notice above the field. */
export function nearestLimit(
  limits: Poe2AccountLimits,
  now = Date.now()
): { which: Poe2LimitName; used: number } | null {
  const known = POE2_LIMIT_WINDOWS.flatMap((which) => {
    const used = usedOf(limits[which] ?? null)
    const over = (limits[which]?.resetsAt ?? Infinity) <= now
    return used === null || over ? [] : [{ which, used }]
  })
  return known.toSorted((a, b) => b.used - a.used)[0] ?? null
}
