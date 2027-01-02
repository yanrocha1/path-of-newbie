import type { Poe2Need } from './asks'
import type { RewardsLeft } from '../build/campaign-rewards'
import type { CopiedHead } from '../copied-item'
import type { DamageSkill } from './shown-numbers'
import type { SwapWorseId } from '../swap/swap-worse'
import type { Poe2Attribute } from './item-mod-values'

/** What one mod changes in the character of today, as PoB2 measured it. */
export type Poe2WishGain =
  | {
      /** Something the build is short of; `left` is zero when this solves it. */
      readonly is: 'mend'
      readonly what: Poe2Attribute | 'spirit'
      readonly missing: number
      readonly left: number
    }
  | {
      readonly is: 'number'
      /** More than one only for resistances that rise by the same. */
      readonly what: readonly SwapWorseId[]
      readonly minion: boolean
      readonly by: number
      /** How far one resistance is from its limit today; null when that is not what it is for. */
      readonly short: number | null
    }
  /** A fraction of today's (0.12 = +12%). */
  | {
      readonly is: 'share'
      readonly what: 'damage' | 'effectiveLife'
      readonly minion: boolean
      readonly by: number
      /** Only of a damage. */
      readonly skill?: DamageSkill
    }

/** One thing to look for, measured by itself on the worn piece with all the rest as it is. */
export type Poe2PieceWish = {
  /** The mod in the game's English, with the middle roll of a tier the level allows. */
  readonly lines: readonly string[]
  /** The line of the worn piece that gives it room; null when there is room already. */
  readonly instead: string | null
  /** `instead` is the same mod with a lower roll. */
  readonly better: boolean
  readonly gain: Poe2WishGain
  /** The whole of it in damage and in toughness, each a fraction of today's. */
  readonly both?: { readonly damage: number; readonly defence: number }
}

/** What one line of the worn piece does for the character, measured by taking it away. */
export type Poe2LineRole = {
  /** As the engine writes it, in the game's English. */
  readonly line: string
  /** `spare`: there is enough of it without this line. `silent`: taking it away changes no number the
   *  engine has. `unknown`: it changes one the app cannot tell the worth of. */
  readonly is: 'holds' | 'weak' | 'spare' | 'silent' | 'unknown'
  /** What would be lost without it. */
  readonly gives: Poe2WishGain | null
  /** A small number: the same line as a realistic piece has it at the level of the person. */
  readonly usual?: string
  /** Without it something of the build would stop working. */
  readonly asked?: Poe2Attribute | 'spirit'
  /** In damage and toughness together, a fraction of today's. */
  readonly worth: number
}

export type Poe2PieceWishes = {
  /** `good`: no mod helps more than those it has. `costs`: some do, but each takes something away.
   *  `unique`: it is worn for what no other piece does, so nothing is suggested. `not-measured`: PoB2
   *  has no numbers for the mods of a flask or a charm. */
  readonly status: 'wishes' | 'good' | 'costs' | 'unique' | 'not-measured'
  /** At most three, the most helpful first, and all of them fit in one piece. */
  readonly wishes: readonly Poe2PieceWish[]
  /** As `wishes`, and no line that holds the piece goes away for them. Only where `lines` are. */
  readonly gains?: readonly Poe2PieceWish[]
  /** Only the lines the engine could take away one by one. */
  readonly lines?: readonly Poe2LineRole[]
  /** How many more lines the piece takes. */
  readonly free?: number
}

/** An answer always says which piece it is about: the person's own, or the one the build asks for. */
export type Poe2WishesOfPiece = Poe2PieceWishes & {
  /** The piece the person said they wear there, `head` as the game writes it. Null when they said
   *  nothing of that place. */
  readonly own: {
    readonly head: CopiedHead
    readonly lent?: true
    /** What the bonuses of the campaign nobody knows they took could still give them. */
    readonly rewardsLeft?: RewardsLeft
  } | null
}

export type Poe2PieceWishesRequest = {
  readonly slot: string
  /** Of the person, who may be below the stage of the build. */
  readonly level: number
}

/** One part of the reading, from the place where the last one stopped. */
export type Poe2PieceWishesParams = Poe2PieceWishesRequest & {
  /** Only the mods that give this. */
  readonly only?: Poe2Need
  readonly cursor: number
}
