import type { ItemKind } from '../build/item-kinds'
import type { ItemSlot } from '../highlight-targets'

/** The six acts, and then the beginning of the endgame. */
export const LEVELING_ACTS = [1, 2, 3, 4, 5, 6, 7] as const
export type LevelingActId = (typeof LEVELING_ACTS)[number]
export const ENDGAME_ACT = 7

/** Words of ours in both languages of the app; what the AI wrote is the same in both. */
export type LevelingText = { readonly pt: string; readonly en: string }

/** `done`: the person marked it. `seen`: the game itself told. `now`: the next one, at most one in the
 *  whole plan. `later`: every other. */
export type LevelingState = 'done' | 'seen' | 'now' | 'later'

/** Who says it: the app's table of the campaign, the guide's stages, or the AI. */
export type LevelingFrom = 'campaign' | 'guide' | 'ai'

/** Never on the screen, in a hint or told to the AI with spoilers off. Every other field of a plan is
 *  free of areas, bosses and quests, so this is the only one to hide. */
export type LevelingSpoiler = {
  /** The game's own names, in English. Null where there is none. */
  readonly area: string | null
  readonly target: string | null
  readonly how: LevelingText | null
}

/** One icon each: a reward gives one or more of them. */
export type LevelingGain =
  | 'points'
  | 'spirit'
  | 'fire'
  | 'cold'
  | 'lightning'
  | 'life'
  | 'mana'
  | 'charm'
  | 'choice'

export type LevelingOption = {
  readonly id: string
  /** What it gives, without the name of the thing in the game. */
  readonly gives: LevelingText
}

export type LevelingChoice = {
  readonly options: readonly LevelingOption[]
  /** The one for this build, when the AI said it, and its reason. */
  readonly advised: string | null
  readonly why: LevelingText | null
  /** The one taken: the person said it, or the game told. */
  readonly taken: string | null
}

type Common = {
  /** The same one for the same thing whenever the plan is made again, so a mark is never lost. */
  readonly id: string
  readonly act: LevelingActId
  /** The character's level from which it is worth it; null when nobody knows. */
  readonly level: number | null
  readonly state: LevelingState
  readonly from: LevelingFrom
  /** One line of why, when somebody said it. */
  readonly why: LevelingText | null
}

/** A permanent bonus of the campaign. */
export type LevelingBonus = Common & {
  readonly kind: 'bonus'
  /** Only what it gives: "+30 Spirit". */
  readonly title: LevelingText
  readonly gains: readonly LevelingGain[]
  readonly choice: LevelingChoice | null
  readonly spoiler: LevelingSpoiler | null
}
export type LevelingAscendancy = Common & {
  readonly kind: 'ascendancy'
  readonly title: LevelingText
  /** Which points of the ascendancy: 2 for the first time, then 4, 6 and 8. */
  readonly upTo: number
  readonly spoiler: LevelingSpoiler | null
}
/** What a gem asks besides its level, only where it matters. */
export type GemWarnings = {
  /** The ascendancy gives it: nobody cuts it, and not before these points of it. */
  readonly given?: { readonly upTo: number; readonly points: readonly number[] }
  /** It does not work with what the plan has in hand at its level. */
  readonly needs?: {
    /** The weapons it goes with, in the game's words. */
    readonly weapons: readonly string[]
    /** When the plan brings one, and for which set; null when it never does. */
    readonly from: number | null
    readonly weaponSet?: 1 | 2
  }
  /** With all that keeps Spirit at its level, more than there is. */
  readonly spirit?: {
    readonly asks: number
    readonly has: number
    /** Some of it is of the pieces the guide asks for, and not of the campaign. */
    readonly ofPieces: boolean
    /** Those pieces give more, and the guide does not say how much: none of it is in `has`. */
    readonly isOpen?: true
  }
}
/** Names of gems and pieces are the game's, in English, as in the build. */
export type LevelingGem = Common &
  GemWarnings & {
    readonly kind: 'gem'
    readonly gem: string
    /** The gem it takes the place of. */
    readonly instead: string | null
  }
export type LevelingSupport = Common &
  GemWarnings & {
    readonly kind: 'support'
    readonly gem: string
    /** The skill it goes in. */
    readonly skill: string
    readonly instead: string | null
    /** Percent of damage the swap gives, measured by the engine at that level. Missing when nobody
     *  measured it: never to be guessed. */
    readonly damage?: number
  }
export type LevelingPiece = Common & {
  readonly kind: 'piece'
  readonly slot: ItemSlot
  /** A unique's name; null for any other piece. */
  readonly unique: string | null
  readonly base: string | null
  /** What to look for in it, the most important first. */
  readonly lookFor: readonly LevelingText[]
  /** The name of what leaves the build from its very place; null when the guide does not make that
   *  sure, and missing in what no guide told. */
  readonly leaves?: string | null
  /** The weapon of the first set that goes to the second one, while this one takes its place. */
  readonly swaps?: { readonly unique: string | null; readonly base: string | null }
  /** Of which set of weapons, in a build with both. */
  readonly weaponSet?: 1 | 2
  /** What is to be in the hand, where the guide says no more than that. */
  readonly held?: ItemKind
  /** The author's own words of a piece they do not name. Never told to the AI. */
  readonly said?: string
}
export type LevelingPoints = Common & {
  readonly kind: 'points'
  /** Points that come in with this stage of the guide, and those to give back. */
  readonly take: number
  readonly back: number
  /** Points that stay and only change the set of weapons they are of. */
  readonly moves?: number
  /** Points of its tree the person has once it is done, where the game showed what they have. */
  readonly upTo?: number
  /** Only if a point is left: the person may have it, and nobody knows. */
  readonly isMaybe?: true
  /** The levels until this one give them, a few at a time. */
  readonly isSpread?: true
  /** The named points they lead to, the nearest first; missing when the app does not know. */
  readonly toward?: readonly { readonly id: number; readonly name: string }[]
}
export type LevelingFlask = Common & {
  readonly kind: 'flask'
  /** The game's word for the size, as "Greater". */
  readonly name: string
  readonly life: number
  readonly mana: number
}

export type LevelingStep =
  | LevelingBonus
  | LevelingAscendancy
  | LevelingGem
  | LevelingSupport
  | LevelingPiece
  | LevelingPoints
  | LevelingFlask
export type LevelingStepKind = LevelingStep['kind']

export type LevelingLink = {
  readonly gem: string
  /** The step of this act that brings it; null when it was in use before. */
  readonly step: string | null
}
/** A skill in use in an act, with its supports. */
export type LevelingSkill = LevelingLink & {
  readonly main: boolean
  readonly supports: readonly LevelingLink[]
}

/** What nobody told, to be said and never guessed. `gems`, `pieces`, `points`: the guide does not say
 *  them for this act. */
export type LevelingUnknown = 'gems' | 'pieces' | 'points'

export type LevelingAct = {
  readonly id: LevelingActId
  readonly state: 'done' | 'now' | 'later'
  /** About the character's level at the beginning and at the end; no end in the endgame. */
  readonly from: number
  readonly to: number | null
  /** What the elemental resistances lose there: two when it goes up before the act ends. */
  readonly penalty: readonly number[]
  /** What each elemental resistance should reach, of a guide's average; null when none matters yet. */
  readonly goal: number | null
  /** In the order to be done. */
  readonly steps: readonly LevelingStep[]
  /** Empty when nobody told the gems of this act. */
  readonly skills: readonly LevelingSkill[]
  readonly unknown: readonly LevelingUnknown[]
}

/** What the campaign gave so far, of the bonuses done or seen, and all it gives. */
export type LevelingEarned = {
  readonly has: LevelingTotals
  readonly all: LevelingTotals
}
export type LevelingTotals = {
  readonly points: number
  readonly spirit: number
  readonly fire: number
  readonly cold: number
  readonly lightning: number
  /** +20, and apart from it +5%. */
  readonly life: number
  readonly lifePercent: number
  readonly manaPercent: number
  readonly charms: number
  readonly ascendancy: number
}

export type LevelingPlan = {
  /** The kept build and its path the plan is of. */
  readonly build: string
  readonly path: string
  /** The AI wrote part of it. */
  readonly byAi: boolean
  /** The AI wrote one, shown or put aside: nothing of it is lost while the app's is in use. */
  readonly hasAi: boolean
  /** The level the guide begins at; null when it does not say. */
  readonly begins: number | null
  /** Always all seven, in order. */
  readonly acts: readonly LevelingAct[]
  /** The highest act reached. */
  readonly now: LevelingActId
  /** What says it: the areas in the game's log, the level alone, or the person. Null: nothing does,
   *  and `now` is the first. */
  readonly nowFrom: 'game' | 'level' | 'person' | null
  /** The act the person is in at this moment, when they went back to an earlier one. */
  readonly backIn: LevelingActId | null
  readonly level: number | null
  /** The step with the state `now`; null when nothing is left. */
  readonly next: string | null
  /** The one for who has no point to spend, when it is another; null when there is none. */
  readonly beside?: string | null
  /** The points to take only if one is left, by their step: nobody knows whether there is one. */
  readonly spare?: string
  /** Points of the bonuses nobody knows whether the person took. */
  readonly unsaid?: number
  /** To ask, once, whether they took all the bonuses up to here. */
  readonly asks?: true
  /** They said yes at this very level, and may take it back. */
  readonly saidAll?: true
  /** Bonuses of acts already behind that nobody marked, by their step's id. */
  readonly left: readonly string[]
  readonly over: { readonly is: boolean; readonly from: 'game' | 'person' | null }
  readonly earned: LevelingEarned
}
