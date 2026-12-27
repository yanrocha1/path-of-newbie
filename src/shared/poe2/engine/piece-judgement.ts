import type { Poe2PlannedRune } from './plan-crafts'
import type { Poe2PiecePlace, Poe2PieceRefusal } from './plan-pieces'
import type { Poe2MeasuredChange, Poe2UpgradeMends } from './upgrade-values'

export type Poe2PieceMod = {
  /** In the game's English. */
  readonly line: string
  /** The middle one when the line has two numbers. */
  readonly value: number
  /** 1 is the best tier its base takes, out of `tiers`; null when the text does not make it certain. */
  readonly tier: number | null
  readonly tiers: number | null
  /** The tier its value compares to, whether one mod wrote the line or two added up: what a buyer sees.
   *  Never to be shown as its tier. */
  readonly likeTier: number | null
  readonly likeTiers: number | null
  /** Its names on the trade site. */
  readonly ids: readonly string[]
}

/** What the text of an item says by itself, before anything is measured. */
export type Poe2PieceFacts = {
  readonly name: string
  /** The name of a rare or unique, without its base. */
  readonly title: string | null
  readonly base: string
  readonly unique: boolean
  readonly kind: 'gear' | 'jewel' | 'flask' | 'charm'
  /** What it takes to wear it. */
  readonly level: number
  /** What decides the mods it can have; null when the text does not say. */
  readonly itemLevel: number | null
  readonly characterLevel: number
  /** Rune sockets. */
  readonly sockets: number
  /** Its base has more rune sockets, or quality, than bases usually come with. */
  readonly exceptional: boolean
  /** Its category on the trade site. */
  readonly category: string | null
  readonly mods: readonly Poe2PieceMod[]
  /** Where the person already wears it. */
  readonly wornAt: string | null
  /** It is still just as the build file has it. */
  readonly same: boolean
}

export type Poe2PieceAnswer =
  /** Better in something, worse in nothing. */
  | 'better'
  /** The same, once the person has the level or the attributes. */
  | 'better-later'
  /** Not as it is, but better with the runes in `withRunes`, and better than new runes in the piece
   *  it replaces. */
  | 'with-runes'
  /** It gives damage or toughness and takes something else: the person decides. */
  | 'trade-off'
  | 'not-better'
  | 'same'
  /** Nothing in this build could wear it, or it would make another build. */
  | 'other-build'
  | 'cannot-tell'

export type Poe2CannotTell =
  | Exclude<Poe2PieceRefusal, 'level'>
  | 'other-language'
  | 'unidentified'
  | 'not-equipment'
  /** `flaskValues` measures it while it lasts. */
  | 'flask'
  | 'no-open-socket'
  /** Worn in a place that is not compared yet. */
  | 'unknown-place'
  /** It would go in the second weapon set, where no skill of its own deals damage to measure. */
  | 'other-set'
  /** It looks worse, but does something the numbers leave out. */
  | 'not-counted'

export type Poe2JudgedPlace = Omit<Poe2PiecePlace, 'refused' | 'path' | 'opens'> & {
  readonly answer: Poe2PieceAnswer
  /** In the weapon set the main skill does not use, the skill the numbers are about. */
  readonly otherSetSkill: string | null
  /** Where that skill is, to measure more of it. */
  readonly otherSetGroup: number | null
  readonly change: Poe2MeasuredChange & {
    /** PoB2's name of every number that gets more than 1% better. */
    readonly better: readonly string[]
    readonly mends?: Poe2UpgradeMends
  }
  /** One of the two pieces does something the numbers leave out, so there may be a loss in it. */
  readonly unsure: boolean
}

export type Poe2PieceJudgement = {
  readonly answer: Poe2PieceAnswer
  /** Only for `cannot-tell` and `other-build`. */
  readonly reason: Poe2CannotTell | null
  /** Null when the text is not an item PoB2 knows. */
  readonly facts: Poe2PieceFacts | null
  /** Lines PoB2 does not read, so they count for nothing. */
  readonly unread: readonly string[]
  /** The minions fight for the person, so the damage to look at is in `hits`. */
  readonly minion: boolean
  /** The best place for it first. */
  readonly places: readonly Poe2JudgedPlace[]
  /** The runes to put in it, in the first place, and what it gives then. */
  readonly withRunes: {
    readonly runes: readonly Poe2PlannedRune[]
    readonly change: Poe2JudgedPlace['change']
  } | null
}
