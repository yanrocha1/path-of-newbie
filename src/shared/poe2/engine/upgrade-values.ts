import type { Poe2EngineUnavailableReason } from './engine-ipc'
import type { Poe2Attribute } from './item-mod-values'

/** Each number is a fraction of today's (0.12 = +12%); null when the build has nothing to compare. */
export type Poe2UpgradeGain = {
  readonly damage: number | null
  /** Hits alone: bleeding, poison and ignite from several minions do not add up on one enemy. */
  readonly hits: number | null
  readonly toughness: number | null
  readonly minionToughness: number | null
  readonly area: number | null
  readonly speed: number | null
  /** Extra Spirit asked for (0.3 = 30% more): fewer minions fit, which damage per minion hides.
   *  Never above zero when the build is short of Spirit and becomes less so. */
  readonly spiritUsed: number | null
  /** Extra mana per use (0.2 = 20% more). */
  readonly manaCost: number | null
}

/** How much of each requirement would be missing after the change. */
export type Poe2UpgradeLacks = Partial<Readonly<Record<Poe2Attribute | 'spirit', number>>>

/** What the build is short of today and will be less, or no more, after the change. */
export type Poe2UpgradeMends = Partial<
  Readonly<Record<Poe2Attribute | 'spirit', { readonly was: number; readonly left: number }>>
>

export type Poe2MeasuredChange = {
  readonly gain: Poe2UpgradeGain
  /** PoB2's name of every number that gets more than 1% worse, such as "ManaRegenRecovery". */
  readonly worse: readonly string[]
  readonly lacks: Poe2UpgradeLacks | null
}

export type Poe2WornSupport = {
  /** Its place in the skill's gem list, 1-based. */
  readonly index: number
  readonly gemId: string
  readonly name: string
  readonly gain: Poe2UpgradeGain
  /** False when PoB2 reads only part of its effect, or none: it may do more in play. */
  readonly seen: boolean
}

export type Poe2SupportOption = {
  readonly gemId: string
  readonly name: string
  readonly lineage: boolean
  /** False when it has a line PoB2 ignores, which may be a drawback. */
  readonly fullyRead: boolean
  readonly swaps: readonly (Poe2MeasuredChange & { readonly index: number })[]
}

/** Every support the skill accepts in the real game, measured in each place of the skill. */
export type Poe2SupportValues = {
  readonly group: number
  readonly skill: string
  readonly minion: boolean
  readonly worn: readonly Poe2WornSupport[]
  /** The place of one more support; the build file does not say whether that socket is open. */
  readonly freeIndex: number | null
  readonly supports: readonly Poe2SupportOption[]
}

export type Poe2SupportSwapParams = {
  readonly group: number
  readonly index: number
  /** Without it, the support in that place comes out. */
  readonly gemId?: string
}

type NodeChange = Poe2MeasuredChange & {
  readonly id: number
  readonly name: string
  readonly kind: 'normal' | 'notable' | 'keystone'
  readonly stats: readonly string[]
  /** Every node that comes in or out with this one, itself included. */
  readonly nodes: readonly number[]
  readonly points: number
  /** Attribute nodes among them: the person still picks which attribute each one gives. */
  readonly attributePoints: number
  readonly fullyRead: boolean
}

export type Poe2NodeToAdd = NodeChange & {
  /** The node of today that the path starts from. */
  readonly from: number | null
}

export type Poe2NodeToRemove = NodeChange & {
  /** False when PoB2 reads only part of this one node's effect, or none. */
  readonly seen: boolean
}

export type Poe2NodeValues = {
  /** Whose damage counts: every minion skill, the main skill, or those the person included. */
  readonly measured: 'all-minions' | 'main-skill' | 'included-skills'
  readonly mainSkill: string
  readonly minion: boolean
  readonly pointsUsed: number
  /** The most this level can have, with every campaign reward taken. */
  readonly mostPoints: number
  readonly adds: readonly Poe2NodeToAdd[]
  readonly removes: readonly Poe2NodeToRemove[]
}

export type Poe2NodeSwap = {
  readonly add: Poe2NodeToAdd
  readonly remove: readonly Poe2NodeToRemove[]
}

export type Poe2MeasuredNodeSwap = Poe2NodeSwap & Poe2MeasuredChange

export type Poe2TreeUpgrades = {
  readonly values: Poe2NodeValues
  readonly swaps: readonly Poe2MeasuredNodeSwap[]
}

export type Poe2UnreadReason =
  | Poe2EngineUnavailableReason
  | 'unsupported-piece'
  | 'unsupported-skill'
  | 'build-changed'
  | 'cancelled'

/** Numbers read for the phase in view, without changing what the screen shows. */
export type Poe2PhaseReading<T> =
  | {
      readonly status: 'calculated'
      /** The phase these numbers are for; the one in view may have changed while they were read. */
      readonly phaseKey: string
      readonly values: T
    }
  | { readonly status: 'not-calculated'; readonly reason: Poe2UnreadReason }
