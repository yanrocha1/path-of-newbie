import type { Poe2MeasuredChange } from './upgrade-values'

/** Why a pasted piece cannot be worn. Another kind of weapon, or a skill the damage counts on that
 *  would go away, make another build and not a swap. PoB2 does not know what a Timeless jewel turns
 *  each passive into. */
export type Poe2PieceRefusal =
  | 'not-recognised'
  | 'wrong-slot'
  | 'level'
  | 'other-weapon'
  /** It goes beside a weapon, and the one in use takes both hands and is what the skill works with. */
  | 'needs-main'
  | 'loses-skill'
  | 'changes-tree'

/** A real piece the person may wear. PoB2 only knows the game's text in English. */
export type Poe2PieceCandidate = {
  /** As copied from the game or from the trade site. */
  readonly raw: string
  /** In whatever currency the person uses for the budget; without it, the piece is already theirs. */
  readonly price?: number
}

/** How to measure a piece for a verdict, and not for a plan. */
export type Poe2PieceView = {
  /** The person's level refuses no piece, and each plan also says what gets better. */
  readonly ahead?: boolean
  /** As if the person held the other weapon set, by the skill in this place. */
  readonly otherSet?: number
}

export type Poe2PlanPiece = { readonly slot: string; readonly raw: string }

/** One place a pasted piece may go, and what PoB2 cannot put in numbers there. */
export type Poe2PiecePlace = {
  readonly slot: string
  readonly refused: Poe2PieceRefusal | null
  /** The passives still to take on the way to this jewel socket; empty when the place is open. */
  readonly path: readonly number[]
  /** For a jewel that lets passives be taken without a path, or from another start: how many notables
   *  it opens from here. Null for any other piece. */
  readonly opens: number | null
  /** The piece that comes out; null when nothing is worn there. */
  readonly out: string | null
  /** What leaves the other hand with it, when one of the two weapons takes both. */
  readonly outToo?: string | null
  /** A weapon for both hands comes off, and the numbers have nothing in the hand beside this piece. */
  readonly emptyHand?: true
  /** Lines of the worn piece that PoB2 does not read: whatever they do is lost unseen. */
  readonly outUnread: readonly string[]
  /** Skills that go away with the worn piece. The numbers already count it. */
  readonly lostSkills: readonly string[]
  /** Skills only the new piece gives. The numbers do not count them. */
  readonly newSkills: readonly string[]
  /** Runes of the worn piece that the numbers put in its empty sockets: the person buys them again. */
  readonly runes: readonly string[]
  /** The passive anointed on the worn amulet, counted on the new one: the person does it again. */
  readonly anoint: string | null
}

export type Poe2ReadPiece = {
  /** Null when PoB2 does not know the base, as with text in another language. */
  readonly name: string | null
  /** Lines PoB2 does not read, so they count for nothing. */
  readonly unread: readonly string[]
  /** How many jewels with this name the tree takes; null when there is no limit. */
  readonly limit: { readonly name: string; readonly most: number } | null
  readonly places: readonly Poe2PiecePlace[]
}

/** What became of each pasted piece, in the order they came. */
export type Poe2PieceVerdict = Pick<Poe2ReadPiece, 'name' | 'unread'> & {
  readonly status: 'chosen' | 'not-chosen' | 'over-budget' | 'refused'
  readonly refused: Poe2PieceRefusal | null
  /** The piece by itself in its best place, with all the rest as it is today. */
  readonly alone: (Poe2MeasuredChange & { readonly slot: string }) | null
  /** Only for a jewel that opens the tree: the best whole plan found with it, to set beside the plan
   *  chosen. It is not what the jewel gives. */
  readonly wholePlan: (Poe2MeasuredChange & { readonly slot: string }) | null
}

export type Poe2PlannedPiece = Omit<Poe2PiecePlace, 'refused'> &
  Pick<Poe2ReadPiece, 'unread'> & {
    /** Its place in the candidates. */
    readonly candidate: number
    readonly name: string
    readonly price: number
    /** What the whole plan would lose without it. */
    readonly share: number
  }
