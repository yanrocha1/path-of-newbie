import type { Poe2MeasuredChange, Poe2NodeValues } from './upgrade-values'

/** A skill gem at another level or quality, by the place of its skill in the file. */
export type Poe2PlanGem = {
  readonly group: number
  readonly level?: number
  readonly quality?: number
}

/** What one level of a skill gem gives the whole build, damage and survival together: 0.12 = +12%. */
export type Poe2GemGain = { readonly skill: string; readonly gain: number }

export type Poe2GemStep = Poe2MeasuredChange & { readonly to: number }

/** One skill gem the person can still improve. Gems from items and corrupted ones stay as they are. */
export type Poe2GemUpgrade = {
  readonly group: number
  readonly skill: string
  readonly level: number
  readonly quality: number
  /** Each level above it that the character can already use, since the last ones cost the most. */
  readonly toLevels: readonly Poe2GemStep[]
  /** Quality at its natural most; null when the gem has it. */
  readonly toQuality: Poe2GemStep | null
}

export type Poe2GemUpgrades = {
  readonly measured: Poe2NodeValues['measured']
  readonly minion: boolean
  readonly gems: readonly Poe2GemUpgrade[]
  /** All of them at the best level and quality at the same time; null with nothing left to improve. */
  readonly together: Poe2MeasuredChange | null
}
