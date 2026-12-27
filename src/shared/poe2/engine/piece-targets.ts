import type { Poe2MeasuredChange, Poe2NodeValues } from './upgrade-values'

export type Poe2PieceTargetOptions = {
  readonly goal: 'damage' | 'toughness' | 'both'
  /** The strongest version of each mod, instead of one that is easier to find. */
  readonly great?: boolean
  /** Also counts what a ring or belt only has when made in that part of the Breach's Genesis Tree.
   *  Without it, the examples are pieces found anywhere. */
  readonly breachTree?: 'minion' | 'caster'
  /** Passive points still to spend; the file does not say, so the person does. */
  readonly sparePoints?: number
}

/** A jewel socket to take, measured with a jewel like `mods` in it. */
export type Poe2SocketTarget = Poe2MeasuredChange & {
  readonly slot: string
  readonly base: string
  readonly mods: readonly string[]
  /** The passives on the way, the socket included; an attribute one by the attribute to pick. */
  readonly nodesIn: readonly string[]
  /** What to give back to pay for the way. */
  readonly nodesOut: readonly string[]
}

/** A piece worth looking for: an example the game allows, measured whole, and not one for sale. */
export type Poe2PieceTarget = Poe2MeasuredChange & {
  readonly slot: string
  /** Null for an empty jewel socket. */
  readonly out: string | null
  readonly base: string
  /** The mods of the example, with middle rolls and in the game's English. */
  readonly mods: readonly string[]
  /** Lines of the worn piece that PoB2 does not read: whatever they do is lost unseen. */
  readonly outUnread: readonly string[]
  /** Skills that go away with the worn piece. The numbers already count it. */
  readonly lostSkills: readonly string[]
}

export type Poe2PieceTargets = {
  readonly measured: Poe2NodeValues['measured']
  readonly minion: boolean
  /** The first one is the piece to change first. */
  readonly targets: readonly Poe2PieceTarget[]
  /** Places where a better piece takes something away, in `worse`: the person decides if it pays. */
  readonly tradeOffs: readonly Poe2PieceTarget[]
  /** The sockets worth opening. The first ones take nothing away. */
  readonly sockets: readonly Poe2SocketTarget[]
  /** Places where no such piece beats the worn one. */
  readonly keep: readonly string[]
}
