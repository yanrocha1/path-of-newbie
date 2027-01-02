import type { Paid } from '../shopping/paid-for'
import type { ClassNameId } from '../class-names'
import type { JewelAsk } from '../live/jewel-place'
import type { OwnPlace, OwnSlot } from '../live/own-pieces'
import type { Poe2CannotTell, Poe2PieceAnswer, Poe2UnreadReason } from '../engine'
import type { DamageSkill } from '../engine/shown-numbers'
import type { ItemPrice } from '../prices'
import type { SwapWorseId } from '../swap'
import type { AdjustedAd } from '../trade/adjusted-ads'
import type { AdjustChoice, AdjustChosen, AdjustedWorth, AdjustLine } from '../trade/adjust-lines'
import type { TradeQuery } from '../trade/trade-link'
import type { ItemWording } from './item-wording'
import type { CopiedWorth } from '../trade/copied-worth'
import type { PieceTriage } from '../upgrades'
import type { CopiedAbout } from './about-item'
import type { CopiedAlone } from './item-alone'
import type { Given } from './item-gives'
import type { CopiedHead } from './item-text'

/** The item the person copied in the game. Only the app's own window uses these; the small window
 *  is told through what it already looks at, and asks through what it already may do. */
export const POE2_COPIED_ITEM_CHANNELS = {
  // The app's window asks.
  get: 'poe2CopiedItem:get',
  setOn: 'poe2CopiedItem:setOn',
  setAsksSite: 'poe2CopiedItem:setAsksSite',
  siteTold: 'poe2CopiedItem:siteTold',
  checkCloser: 'poe2CopiedItem:checkCloser',
  linesToAdjust: 'poe2CopiedItem:linesToAdjust',
  adjust: 'poe2CopiedItem:adjust',
  dropAdjusted: 'poe2CopiedItem:dropAdjusted',
  dismiss: 'poe2CopiedItem:dismiss',
  // It is told.
  changed: 'poe2CopiedItem:changed',
  wanted: 'poe2CopiedItem:wanted'
} as const

export type CopiedNeed = 'str' | 'dex' | 'int' | 'spirit'

/** One thing worth reading beside the answer. */
export type CopiedReason =
  | {
      readonly is: 'number'
      readonly what: SwapWorseId
      /** Of the minion, not of the person's character. */
      readonly minion: boolean
      readonly before: number
      readonly after: number
      readonly better: boolean
      /** Only of a damage, and missing in what older versions kept. */
      readonly skill?: DamageSkill
    }
  | { readonly is: 'lack'; readonly what: CopiedNeed; readonly missing: number }
  /** The build is short of it today. With the item, `left` is what still is: zero when it is solved. */
  | {
      readonly is: 'mend'
      readonly what: CopiedNeed
      readonly missing: number
      readonly left: number
    }
  /** `has`: of the person, never of a stage of the build. Null while it is not known. */
  | { readonly is: 'level'; readonly asks: number; readonly has: number | null }
  /** The game itself wrote that the person cannot use it. */
  | { readonly is: 'game' }
  /** One of its lines that other builds want, as the game writes it. `plain`: only what it does, good or
   *  bad. */
  | {
      readonly is: 'mod'
      readonly line: string
      readonly tier: number | null
      readonly plain?: true
    }
  /** What the item gives by itself. `goal`: how much the build ends with there, when this is short of it. */
  | ({ readonly is: 'gives'; readonly wanted: boolean; readonly goal: number | null } & Given)

export type CopiedPlace = {
  /** The engine's name of the place, and what is worn there today. */
  readonly slot: string
  readonly out: string | null
  /** What leaves the other hand with it, when one of the two weapons takes both. */
  readonly outToo?: string | null
  /** A weapon for both hands comes off, and the numbers have nothing in the hand beside the item. */
  readonly emptyHand?: true
  /** Only in the weapon set the main skill does not use: the skill its numbers are about. */
  readonly skill: string | null
}

/** Of an item not identified yet; null for what the text or the build does not tell. */
export type CopiedKnown = {
  readonly itemLevel: number | null
  /** The level it asks for, and the person's. */
  readonly asks: number | null
  readonly has: number | null
  /** Whether the build holds that kind of weapon. */
  readonly suits: boolean | null
}

/** Whom the answer is for: the character in play or, with nobody followed, the build on the screens. */
export type CopiedFor =
  | {
      readonly is: 'character'
      readonly className: ClassNameId | null
      readonly level: number | null
    }
  | {
      readonly is: 'build'
      readonly name: string
      readonly className: string
      readonly ascendancy: string | null
    }

/** The build of the person in play is not known, and no other answers for it. */
export type CopiedWhose = 'character-without-build' | 'which-build' | 'which-character'

export type CopiedResult = {
  /** `alone`: the app does not know what the person wears there, so nothing is compared. */
  readonly answer: Poe2PieceAnswer | 'not-measured' | 'alone'
  /** Only for `alone`. */
  readonly alone: CopiedAlone | null
  /** Why nothing can be said, or why this build cannot wear it. */
  readonly why:
    | Poe2CannotTell
    | Poe2UnreadReason
    /** The piece the person kept in that place, `wornUnknown`, is one the engine does not know. */
    | 'worn-unknown'
    /** Some of its lines, in `missed`, have no certain English. */
    | 'lines-missed'
    | CopiedWhose
    | null
  readonly of: CopiedFor | null
  readonly place: CopiedPlace | null
  /** Only a piece the person said they wear is ever compared with. */
  readonly against: 'mine' | null
  readonly wornUnknown: string | null
  /** The skill whose damage was measured, also when it is not among the reasons. */
  readonly damageSkill?: DamageSkill
  /** What is missing for the swap, whatever the answer is. Without the level, or when the game says so,
   *  the item cannot be used yet. Short of an attribute it is worn, and something else may stop. */
  readonly needs: readonly CopiedReason[]
  readonly reasons: readonly CopiedReason[]
  /** How many more things get worse than the reasons say. */
  readonly moreWorse: number
  /** Where it serves in the other weapon set, when it serves in both. */
  readonly also:
    | (Pick<CopiedResult, 'answer' | 'against' | 'needs' | 'reasons' | 'moreWorse'> & {
        readonly place: CopiedPlace
      })
    | null
  /** Rewards of the campaign the file does not mark could give what is said to be lacking. */
  readonly rewardsMayCover: boolean
  /** Those rewards are of the person, and not of the file of the build. */
  readonly rewardsOf?: 'person'
  /** Still in the campaign, and a resistance here already counts what the game takes after it. */
  readonly endPenalty: boolean
  /** The build stood in for something of the person the app does not know: the other pieces, the tree
   *  or the level. */
  readonly lent?: true
  /** The runes that make it worth wearing. */
  readonly withRunes: readonly string[]
  /** One of the two pieces does something the numbers leave out. */
  readonly unsure: boolean
  /** The person buys these again: the numbers count the ones of the worn piece in it. */
  readonly again: readonly string[]
  /** The first line nobody could read, for the person to weigh. */
  readonly unread: string | null
  /** Lines not understood of an item that is not in English, as the person sees them. */
  readonly missed: readonly string[]
  /** Only for what the person will not wear. A guess by its modifiers, never by a price. */
  readonly sale: Pick<PieceTriage, 'answer' | 'why'> | null
  /** The search for others like it. Only the person opens it. */
  readonly search: TradeQuery | null
  /** Only of one not identified yet. */
  readonly known?: CopiedKnown
}

/** What became of saying "I wear it" by copying the item twice. */
export type CopiedKept =
  | {
      readonly is: 'kept'
      readonly slot: OwnPlace
      /** The names of what came off for it. */
      readonly instead: readonly string[]
      /** It was already there, so nothing changed. */
      readonly already: boolean
      /** A jewel that took the place of what it was before a change. */
      readonly renewed?: true
      /** The other places where one with the very same words is: two equal rings are two pieces. */
      readonly equal?: readonly OwnSlot[]
      /** The character it was kept for, as in `OwnPieces.character`. */
      readonly character: string | null
      /** Who that is, while the app knows of others. The level only tells it from one of the same
       *  class. */
      readonly of?: { readonly className: ClassNameId; readonly level: number | null }
    }
  | {
      readonly is: 'not-kept'
      readonly why:
        | 'which-character'
        | 'no-place'
        | 'unidentified'
        /** A jewel, and only the person can say which socket. */
        | JewelAsk
        | 'no-socket'
        | 'failed'
    }

/** Another build the person keeps, as the card may call it: by its class, and never by the name of a
 *  character. */
export type CopiedOther = {
  readonly className: ClassNameId | null
  /** Of the same class as the one in play. */
  readonly isAnother: boolean
}

/** The other build this item serves. */
export type CopiedServes = CopiedOther & {
  /** The most it does there. Null when what it does has no number to say. */
  readonly gain: {
    readonly what: Extract<SwapWorseId, 'damage' | 'effectiveLife'>
    readonly percent: number
  } | null
  /** Some piece, level or point there is not known to be the person's, and the finished build stood in. */
  readonly ready: boolean
}

export type CopiedCloser =
  | { readonly is: 'looking' | 'failed' }
  /** The site allows no more for a while, or refused. In ms. */
  | { readonly is: 'wait'; readonly until: number }

export type CopiedAdjusting =
  | { readonly is: 'looking' | 'league' }
  /** `until`: before it the app would not ask again. Without it the person may try at once. In ms. */
  | { readonly is: 'failed'; readonly until?: number }
  /** `queued`: its turn comes by itself, in seconds. The others ask for another press. In ms. */
  | { readonly is: 'queued' | 'wait' | 'stopped'; readonly until: number }

export type AdjustedFound = {
  readonly worth: AdjustedWorth
  readonly chose: readonly AdjustChosen[]
  /** How many are for sale at once like that, of which `ads` are the cheapest. */
  readonly total: number
  readonly ads: readonly AdjustedAd[]
  /** With none for sale, the key of the line to let go first. Only the person does it. */
  readonly tryWithout?: string
}

/** What the search of the app's own value found. */
export type ForSale = Omit<AdjustedFound, 'worth'>

/** The search made again with the lines the person chose. `worth` of the card stays the app's own. */
export type CopiedAdjusted = {
  /** Until it ends, or why nothing came. */
  readonly now?: CopiedAdjusting
  /** What came of it, and of which lines. */
  readonly found?: AdjustedFound
}

export type CopiedItemCard = {
  readonly id: string
  readonly head: CopiedHead
  /** Only of what nobody wears: the whole answer is what it does and what it is worth. */
  readonly about?: CopiedAbout
  /** What the person copied, to go with their question: in English, but for what was not understood. */
  readonly text: string
  /** Its lines that were not understood, known before anything is measured. */
  readonly missed: readonly string[]
  /** Of one copied in another language, its lines as the person sees them. */
  readonly wording?: ItemWording
  /** Of a unique or of what comes in piles, from our own file, and only when the app has prices. */
  readonly price?: ItemPrice
  /** From the official trade site, also of a unique whose mods vary. It comes after the rest. */
  readonly worth?: CopiedWorth
  /** The trade site is asked about it, so `worth` comes and answers for what it is worth. */
  readonly asksWorth?: true
  /** What the person paid for this very item, when the app knows it. */
  readonly paid?: Paid
  /** How a closer look at the value goes, from the press until it ends; `worth` has what came of it. */
  readonly closer?: CopiedCloser
  /** Only in the app's own window and in the whole search. */
  readonly adjusted?: CopiedAdjusted
  /** Only for the whole search. Null when what the value came from is not known any more. */
  readonly forSale?: ForSale | null
  /** What they copy opens the whole search. Its value is the one of the simple card. */
  readonly whole?: true
  readonly kept?: CopiedKept
  /** A jewel with a line that is in none of the game's sentences: nobody knows what it does. */
  readonly hasOddLines?: true
  /** The person never copied an item twice yet: one line teaches it. */
  readonly teach?: true
  /** Null while it is being measured. */
  readonly result: CopiedResult | null
  /** The other kept builds it is still tried in after the answer. They stay after that: the line about
   *  one of them has its room from the start. */
  readonly among?: readonly CopiedOther[]
  readonly serves?: CopiedServes
  /** Sure before that, and only while it takes long: the piece of the person it is being compared with,
   *  and what its own lines give. */
  readonly soon?: {
    readonly against: string
    readonly gives: readonly CopiedReason[]
    /** Lines with no room there. */
    readonly more?: number
    /** These, for the open card. */
    readonly rest?: readonly CopiedReason[]
  }
}

export type CopiedItemState = {
  readonly on: boolean
  /** Windows did not let the app know of new copies. */
  readonly broken: boolean
  /** Whether a copied item is looked for on the trade site. Absent in a version that never asks it. */
  readonly asksSite?: boolean
  readonly card: CopiedItemCard | null
  /** On by itself since the first opening, and the person was not told yet. */
  readonly untold?: boolean
  /** What looking for it on the trade site is was not answered yet, whether it is on or off. Until the
   *  person has it in sight, nothing is looked for. */
  readonly siteUntold?: boolean
}

/** What the person pressed in the small window that only the app can do. */
export type CopiedItemWanted =
  | { readonly id: string; readonly what: 'ask' | 'search' }
  | { readonly id: string; readonly what: 'wear'; readonly slot: OwnSlot }

export type Poe2CopiedItemApi = {
  get: () => Promise<CopiedItemState>
  setOn: (on: boolean) => Promise<CopiedItemState>
  setAsksSite: (on: boolean) => Promise<CopiedItemState>
  /** The notice about the trade site is in sight, or was answered. */
  siteTold: (told: 'shown' | 'closed') => Promise<CopiedItemState>
  dismiss: (id: string) => Promise<void>
  /** Asks the trade site once more about the item of the card. Only a press does it. */
  checkCloser: (id: string) => Promise<void>
  /** The lines of the item of the card. The site is asked nothing. */
  linesToAdjust: (id: string) => Promise<readonly AdjustLine[] | null>
  /** Asks the site for the lines the person chose. Only a press does it. */
  adjust: (id: string, choice: readonly AdjustChoice[]) => Promise<void>
  /** Back to the app's own value, without asking the site. */
  dropAdjusted: (id: string) => Promise<void>
  onChanged: (callback: (state: CopiedItemState) => void) => () => void
  onWanted: (callback: (wanted: CopiedItemWanted) => void) => () => void
}

/** The search the person may open in their own browser: the one its value came from, when there is one. */
export function searchOf({ worth, result, adjusted }: CopiedItemCard): TradeQuery | null {
  if (adjusted?.found) {
    return adjusted.found.worth.search
  }
  if (worth && 'search' in worth && worth.is !== 'looking' && worth.is !== 'queued') {
    return worth.search
  }
  return result && result.sale?.answer !== 'vendor' ? result.search : null
}
