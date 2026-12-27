import type { Poe2MeasuredChange, Poe2NodeValues } from './upgrade-values'

/** A line in the build that PoB2 shows but cannot turn into a number. */
export type Poe2UnreadLine = {
  readonly from: 'item' | 'passive'
  /** Where the item is worn; null for a passive. */
  readonly slot: string | null
  readonly name: string
  /** The game's own text. */
  readonly line: string
}

/** What decides how much of its damage a kind of minion lands in play. PoB2 counts one skill of it,
 *  always within reach of the enemy. */
export type Poe2MinionFacts = {
  readonly group: number
  readonly name: string
  /** The only skill in the number. */
  readonly skill: string
  /** Its other skills, which the number leaves out. */
  readonly others: readonly string[]
  /** How many more it has that PoB2 does not even know. */
  readonly unknown: number
  /** Damage per second of all of them, from hits, as PoB2 counts it. */
  readonly hits: number
  readonly metresPerSecond: number
  readonly reach: number
}

/** What the build has and the numbers leave out. It says nothing about how much each one is worth. */
export type Poe2NotCounted = {
  readonly lines: readonly Poe2UnreadLine[]
  /** Supports with some effect PoB2 does not read, by the skill they are in. */
  readonly supports: readonly { readonly group: number; readonly name: string }[]
  /** Flasks and charms, which only count while they are marked as active. */
  readonly idle: readonly { readonly slot: string; readonly name: string }[]
  readonly minions: readonly Poe2MinionFacts[]
}

type AssumptionValue = string | boolean | null

/** The numbers as they would be with one answer about the fight changed. Never a suggestion to mark
 *  it: the gain is there only when it happens in play. */
export type Poe2AssumptionValue = Poe2MeasuredChange & {
  /** PoB2's name of the option, such as "conditionEnemyShocked". */
  readonly option: string
  readonly now: AssumptionValue
  readonly to: AssumptionValue
}

export type Poe2AssumptionValues = {
  readonly measured: Poe2NodeValues['measured']
  readonly minion: boolean
  /** The enemy every number is against, such as "Pinnacle". */
  readonly enemy: string | null
  /** Only the ones that change a number. */
  readonly assumptions: readonly Poe2AssumptionValue[]
}
