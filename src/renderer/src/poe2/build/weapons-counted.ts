import type { Poe2CalculatedStats } from '../../../../shared/poe2/engine'
import type { WeaponSet } from '../../../../shared/poe2/live'

/** The set the numbers are of, only when it is not the one asked for: without a skill that works with
 *  the weapons of a set, the engine answers for the other. */
export function weaponsInstead(
  stats: Poe2CalculatedStats | null | undefined,
  asked: WeaponSet | undefined
): WeaponSet | null {
  const counted = stats?.phase.activeWeaponSet
  return asked && counted && counted !== asked ? counted : null
}
