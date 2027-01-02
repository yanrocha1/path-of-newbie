import type { Poe2AskedBy } from '../engine/check-up'
import type { Poe2Attribute, Poe2Element } from '../engine/item-mod-values'
import type { UnknownDamage } from '../engine/herald-estimate'
import type { Poe2PieceWish } from '../engine/piece-wishes'
import type { Poe2UnreadReason } from '../engine'
import type { OwnSlot } from '../live/own-pieces'
import type { SwapCard } from '../swap'
import type { TradeQuery } from '../trade/trade-link'
import type { PieceReport } from './piece-verdict'

export type { PieceReport } from './piece-verdict'

export const POE2_IMPROVE_CHANNELS = {
  start: 'poe2-improve:start',
  stop: 'poe2-improve:stop',
  get: 'poe2-improve:get',
  changed: 'poe2-improve:changed'
} as const

/** As many as a person takes in at once. */
export const MOST_IMPROVE_STEPS = 5

/** What to look for on the trade site. The app only writes the address: the person opens it. */
export type ImproveBuy = {
  /** By the engine's name. */
  readonly slot: string
  /** Measured one by one on the worn piece; empty when the place is, or nothing was measured. */
  readonly wishes: readonly Poe2PieceWish[]
  readonly search: TradeQuery
}

/** The bonuses of the campaign nobody knows of may give this much of what is short: never all of it. */
type Maybe = { readonly maybe?: number }

export type ShortResistance = {
  readonly element: Exclude<Poe2Element, 'chaos'>
  readonly now: number
  readonly cap: number
  /** To reach now: in the campaign nobody is at the limit, and only below zero is a hole. */
  readonly enough: number
} & Maybe

/** What does not work, or is how people die. */
export type BrokenStep =
  | (Maybe & {
      readonly kind: 'attribute'
      readonly attribute: Poe2Attribute
      readonly now: number
      readonly need: number
      readonly by?: Poe2AskedBy
      readonly buy: ImproveBuy
    })
  | (Maybe & {
      readonly kind: 'spirit'
      readonly short: number
      /** What to turn off meanwhile, so that the rest works: no more than the best case needs. */
      readonly off: readonly string[]
      readonly buy: ImproveBuy
    })
  | {
      readonly kind: 'resistance'
      readonly low: readonly ShortResistance[]
      readonly buy: ImproveBuy
    }
  /** Places nobody told the app of, for the person to copy what they wear there or say it is empty. */
  | { readonly kind: 'copy'; readonly slots: readonly OwnSlot[] }
  | {
      readonly kind: 'empty'
      readonly slot: string
      /** The person said that nothing is there: nobody asks them to copy it. */
      readonly said?: true
      readonly buy: ImproveBuy
    }
  | { readonly kind: 'charm'; readonly count: number; readonly buy: ImproveBuy }
  /** Sockets of the tree known to be empty, said once; `point` is the first of them. */
  | {
      readonly kind: 'socket'
      readonly point: number
      readonly count: number
      /** What the best lines of a jewel would give there. */
      readonly wishes?: readonly Poe2PieceWish[]
    }

export type FreeStep =
  /** The person has a point to spend, and the build says where. */
  | { readonly kind: 'point'; readonly point: number; readonly to: number | null }
  /** One of the plan of small steps, accepted and undone there. */
  | {
      readonly kind: 'plan'
      readonly plan: string
      readonly step: number
      readonly card: SwapCard
    }

export type PieceStep = { readonly kind: 'piece'; readonly buy: ImproveBuy }

export type ImproveStep = (BrokenStep | FreeStep | PieceStep) & {
  /** In the build already, or taken in the game. */
  readonly done?: true
}

export type ImproveStage = 'broken' | 'free' | 'pieces'

/** What the answer stands on, for the screen to say no more than that. */
export type ImproveAbout = {
  /** The pieces of the person, or only those of the build. */
  readonly of: 'person' | 'build'
  /** The build stands in for something of the person. */
  readonly lent: boolean
  /** Null when neither the game nor the file said it. */
  readonly level: number | null
  /** Why the engine has no whole number for the damage; null when it has. */
  readonly unknownDamage: UnknownDamage | null
  /** What the damage lacks is a weapon in the hand, not a way to count the skill. */
  readonly withoutWeapon?: true
  readonly skill: string
  /** Short only if the rewards of the campaign the file leaves out were not taken. */
  readonly unsure: readonly ('attribute' | 'spirit' | 'resistance')[]
  /** Something is still missing, even if no step says what to do about it. */
  readonly lacks: boolean
  /** Some of it could not be measured. */
  readonly missed: boolean
  /** The app does not know what is worn somewhere on the body: the resistances, the attributes and the
   *  Spirit are not known, and nothing here says them. */
  readonly withoutPieces?: true
}

/** The level they are at, when the steps were found at another, and maybe for another stage. Missing
 *  while these are of now. */
type LevelNow = number | null

/** What is known of each worn piece so far, for the board. */
type Pieces = { readonly pieces?: readonly PieceReport[] }

export type ImproveState =
  | { readonly status: 'none' }
  /** The build or the pieces are others since then. */
  | {
      readonly status: 'changed'
      /** Only because the last piece the app did not know was told. */
      readonly knowsPieces?: true
    }
  | { readonly status: 'failed'; readonly reason: Poe2UnreadReason }
  | (Pieces & {
      readonly status: 'working'
      readonly stage: ImproveStage
      /** By this computer's clock. */
      readonly since: number
      readonly steps: readonly ImproveStep[]
      readonly about: ImproveAbout | null
      readonly levelNow?: LevelNow
    })
  | (Pieces & {
      readonly status: 'ready'
      /** The person stopped it: there may be more. */
      readonly stopped: boolean
      readonly steps: readonly ImproveStep[]
      readonly about: ImproveAbout
      readonly levelNow?: LevelNow
    })

export type Poe2ImproveApi = {
  start: () => Promise<ImproveState>
  stop: () => Promise<ImproveState>
  get: () => Promise<ImproveState>
  onChanged: (callback: (state: ImproveState) => void) => () => void
}
