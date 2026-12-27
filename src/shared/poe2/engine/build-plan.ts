import type { Poe2PlannedAnoint, Poe2PlannedRune, Poe2PlanRune } from './plan-crafts'
import type { Poe2PlanGem } from './gem-upgrades'
import type {
  Poe2PieceCandidate,
  Poe2PieceVerdict,
  Poe2PlannedPiece,
  Poe2PlanPiece
} from './plan-pieces'
import type {
  Poe2MeasuredChange,
  Poe2NodeValues,
  Poe2SupportSwapParams,
  Poe2UpgradeMends
} from './upgrade-values'

export type Poe2PlanAttribute = 'Strength' | 'Dexterity' | 'Intelligence'

/** Everything that differs from the build in the file. Nothing in it is applied: PoB2 only measures it. */
export type Poe2BuildPlan = {
  readonly items: readonly Poe2PlanPiece[]
  readonly runes: readonly Poe2PlanRune[]
  /** The passive to anoint the amulet with; null keeps the one it has. */
  readonly anoint: string | null
  readonly supports: readonly Poe2SupportSwapParams[]
  readonly gems: readonly Poe2PlanGem[]
  readonly add: readonly number[]
  readonly remove: readonly number[]
  /** Those of `add` that go in with a point of the main skill's weapon set, and only count for it. */
  readonly mainOnly: readonly number[]
  /** The attribute of each new attribute node, and of each one that changes. */
  readonly attributes: readonly { readonly id: number; readonly attribute: Poe2PlanAttribute }[]
}

export const UNCHANGED_PLAN: Poe2BuildPlan = {
  items: [],
  runes: [],
  anoint: null,
  supports: [],
  gems: [],
  add: [],
  remove: [],
  mainOnly: [],
  attributes: []
}

export type Poe2MeasuredPlan = Poe2MeasuredChange & {
  readonly plan: Poe2BuildPlan
  /** How far below the least accepted each number in `worse` fell, by its name in the tree model. */
  readonly short: Readonly<Record<string, number>>
  /** PoB2's name of every number that gets more than 1% better, only when asked. */
  readonly better?: readonly string[]
  /** Left out when the build is short of nothing, or stays as short as it is. */
  readonly mends?: Poe2UpgradeMends
  /** The same against another plan, when the measuring started from one. */
  readonly since?: Poe2MeasuredChange & { readonly short: Readonly<Record<string, number>> }
}

/** What one node alone changes in each number of the build. */
export type Poe2NodeEffect = {
  readonly delta: Readonly<Record<string, number>>
  /** PoB2 does not see all this node does, so it stays where it is. */
  readonly hidden: boolean
}

export type Poe2TreeModelNode = {
  readonly id: number
  readonly name: string
  readonly kind: string
  /** In the build of the file, whatever the plan says. */
  readonly taken: boolean
  /** Which weapon set it counts for: both, the one the main skill uses, or the other. */
  readonly set: 'both' | 'main' | 'other'
  readonly links: readonly number[]
  /** A jewel lets it be taken without a path. */
  readonly loose: boolean
  /** The search may take it or give it back. */
  readonly free: boolean
  readonly attribute: Poe2PlanAttribute | null
  readonly options: Readonly<Record<Poe2PlanAttribute, number>> | null
  /** Place of its effect: of coming out when the plan has it, of coming in when not. */
  readonly effect: number | null
}

/** The tree around one plan, as sums the search can do by itself. */
export type Poe2TreeModel = {
  readonly nodes: readonly Poe2TreeModelNode[]
  readonly effects: readonly Poe2NodeEffect[]
  /** The numbers with the plan, and the least each one may fall to. */
  readonly before: Readonly<Record<string, number>>
  readonly floors: Readonly<Record<string, number>>
  readonly minion: boolean
  /** The most points one weapon set may have. */
  readonly mostSetPoints: number
}

export type Poe2OptimizeOptions = {
  readonly goal: 'damage' | 'toughness' | 'both'
  /** Passive points still to spend; the file does not say, so the person does. */
  readonly sparePoints?: number
  /** Skills with one more socket open, by their place in the file. */
  readonly openSockets?: readonly number[]
  /** Lineage supports are rare and expensive, so they come only when asked. */
  readonly lineage?: boolean
  /** Perfect runes and the ones limited to one, which are expensive. */
  readonly rareRunes?: boolean
  /** A new anointment for the amulet. It costs a lot, so it comes only when asked. */
  readonly anoint?: boolean
  /** Real pieces to choose from. The app never looks for them nor for their prices. */
  readonly candidates?: readonly Poe2PieceCandidate[]
  /** Most to spend on all of them, in the same currency as their prices. */
  readonly budget?: number
  /** After the usual search, how long it may go on looking for something better: 60 unless said. The
   *  longer it takes, the less the answer owes to luck. */
  readonly extraSeconds?: number
}

export type Poe2PlanSupport = {
  readonly group: number
  readonly skill: string
  /** The support that comes out; null when the new one goes in an open socket. */
  readonly out: string | null
  readonly in: string
  /** What the whole plan would lose without it: the first to buy is the one that gives most. */
  readonly share: number
}

export type Poe2PlanNode = {
  readonly id: number
  readonly name: string
  readonly kind: string
  /** The attribute to pick; null for any other node. */
  readonly attribute: Poe2PlanAttribute | null
  /** To take with a weapon set point, for the set the main skill uses. */
  readonly mainSetOnly: boolean
}

/** The best set of changes found, measured whole. Without changes, nothing better was found. */
export type Poe2OptimizedBuild = Poe2MeasuredPlan & {
  readonly measured: Poe2NodeValues['measured']
  readonly minion: boolean
  readonly pieces: readonly Poe2PlannedPiece[]
  readonly candidates: readonly Poe2PieceVerdict[]
  readonly runes: readonly Poe2PlannedRune[]
  readonly anoint: Poe2PlannedAnoint | null
  readonly supports: readonly Poe2PlanSupport[]
  readonly nodesIn: readonly Poe2PlanNode[]
  readonly nodesOut: readonly Poe2PlanNode[]
  /** Attribute nodes that stay but should give another attribute. */
  readonly nodesChanged: readonly Poe2PlanNode[]
  /** What the whole plan would lose without the changes in the tree. Below zero when they only give
   *  back what a new piece takes away. */
  readonly treeShare: number
  /** The extra time was over before the search was: with more of it, it may find something better. */
  readonly outOfTime: boolean
}
