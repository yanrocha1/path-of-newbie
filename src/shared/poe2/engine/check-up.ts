import type { Poe2SpiritSkill } from './asks'
import type { Poe2Attribute, Poe2Element } from './item-mod-values'

/** The piece or the gem that asks for the most, by the engine's names. */
export type Poe2AskedBy = { readonly slot: string } | { readonly gem: string }

/** What the build has today, as PoB2 counts it. */
export type Poe2CheckUpFacts = {
  readonly level: number
  readonly resistances: Readonly<
    Record<Poe2Element, { readonly now: number; readonly cap: number }>
  >
  /** Already taken from the elemental resistances. PoB2 counts the 60 of the endgame unless the file
   *  says otherwise, so during the campaign the real ones may be higher. */
  readonly resistancePenalty: number
  /** Still in the acts, by the level of the person or by the penalty in the file. */
  readonly campaign: boolean
  /** What the campaign gives for good and the file does not have. A build made by hand often comes
   *  with none of it marked, and then the person may have it all. The rewards that ask for a choice
   *  are not in the sums. */
  readonly rewards: Readonly<Record<Exclude<Poe2Element, 'chaos'> | 'spirit', number>> & {
    readonly anyTaken: boolean
  }
  /** Chaos damage does nothing to it, so chaos resistance does not matter. */
  readonly chaosImmune: boolean
  readonly attributes: Readonly<
    Record<
      Poe2Attribute,
      { readonly now: number; readonly need: number; readonly by?: Poe2AskedBy }
    >
  >
  /** Below zero, some of the skills that reserve Spirit cannot be on. Above, it may not be spare:
   *  a build imported from the game counts one of each minion. */
  readonly spiritLeft: number
  /** What the skills keep of all the Spirit there is, and how much is of each. */
  readonly spirit?: {
    readonly asked: number
    readonly has: number
    readonly skills: readonly Poe2SpiritSkill[]
  }
  readonly emptySlots: readonly string[]
  readonly emptyRunes: readonly { readonly slot: string; readonly count: number }[]
  /** `best` and `common` are the best movement speed boots of the person's level can have, and the
   *  one just below it, which is far easier to find. */
  readonly boots: {
    readonly name: string
    readonly unique: boolean
    readonly now: number
    readonly best: number
    readonly common: number
  } | null
  readonly charms: { readonly worn: number; readonly limit: number }
  /** A charm answers to being frozen, or it cannot happen. */
  readonly thaws: boolean
  /** Of the main skill, each second it is used without stopping. */
  readonly mana: { readonly pool: number; readonly spent: number; readonly back: number }
}

/** `broken`: the game does not let it work. `missing`: something is empty or short of its limit.
 *  `unsure`: the campaign rewards the file does not mark would be enough, so only the game knows.
 *  `advice`: most players want it, but the person may have a reason not to. */
export type Poe2CheckUpBasis = 'broken' | 'missing' | 'unsure' | 'advice'

export type Poe2CheckUpFinding = { readonly basis: Poe2CheckUpBasis } & (
  | {
      readonly kind: 'attribute'
      readonly attribute: Poe2Attribute
      readonly now: number
      readonly need: number
      readonly by?: Poe2AskedBy
    }
  | {
      readonly kind: 'spirit'
      readonly short: number
      /** What the bonuses of the campaign the file leaves out may give of it: never all. */
      readonly maybe?: number
      /** What is asked of all there is, and what to turn off so that the rest fits: no more than the
       *  best case needs. */
      readonly fit?: {
        readonly asked: number
        readonly has: number
        readonly off: readonly { readonly name: string; readonly spirit: number }[]
      }
    }
  | {
      readonly kind: 'resistance'
      readonly element: Poe2Element
      readonly now: number
      readonly cap: number
    }
  | { readonly kind: 'empty-slot'; readonly slot: string }
  | { readonly kind: 'empty-runes'; readonly slot: string; readonly count: number }
  | { readonly kind: 'empty-charms'; readonly count: number }
  | {
      readonly kind: 'slow-boots'
      readonly name: string
      /** Then they are worn for what else they do, and may well be worth it. */
      readonly unique: boolean
      readonly now: number
      readonly common: number
      readonly best: number
    }
  | { readonly kind: 'freeze' }
  /** How long the mana lasts using the main skill without stopping and without a flask. */
  | { readonly kind: 'mana'; readonly seconds: number }
)

/** What the build lacks, the most urgent first. It never says how much each one is worth. */
export type Poe2CheckUp = {
  readonly facts: Poe2CheckUpFacts
  readonly findings: readonly Poe2CheckUpFinding[]
}
