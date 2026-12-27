import type { Poe2MeasuredChange, Poe2SupportOption, Poe2UpgradeGain } from './upgrade-values'

export type Poe2HittingSwap = Pick<Poe2MeasuredChange, 'worse' | 'lacks'> & {
  /** Its place in the skill's gem list, 1-based. */
  readonly index: number
  /** What it does to the damage of the skill itself; null when nothing. */
  readonly own: Poe2UpgradeGain | null
  /** What it does to the whole build, but only while the person keeps hitting with this skill: PoB2
   *  counts a debuff on the enemy as always there. Null when nothing. */
  readonly whileHitting: Poe2UpgradeGain | null
}

/** Supports of a skill that hits and that the damage of the build does not count, such as a shield
 *  raised between casts. They stay out of every plan: how often it hits is up to the person. */
export type Poe2HittingSkill = {
  readonly group: number
  readonly skill: string
  readonly supports: readonly (Omit<Poe2SupportOption, 'swaps'> & {
    readonly swaps: readonly Poe2HittingSwap[]
  })[]
}
