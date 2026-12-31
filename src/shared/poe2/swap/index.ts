import type { Poe2ItemRarity } from '../build/build-types'
import type { UncountedRewards } from '../build/campaign-rewards'
import { STATS, type HighlightTarget, type ItemSlot, type StatId } from '../highlight-targets'
import type { Poe2EngineUnavailableReason } from '../engine/engine-ipc'
import { SWAP_LIMITS, swapSuggestion, type SwapSuggestion } from './swap-suggestion'
import type { SwapWorse } from './swap-worse'

export * from './swap-suggestion'
export * from './swap-block'
export * from './swap-worse'
export * from './shown-change'

export const POE2_SWAP_CHANNELS = {
  check: 'poe2-swap:check',
  accept: 'poe2-swap:accept',
  undo: 'poe2-swap:undo',
  refused: 'poe2-swap:refused'
} as const

export const SWAP_ATTRIBUTES = ['str', 'dex', 'int'] as const
export type SwapAttribute = (typeof SWAP_ATTRIBUTES)[number]

export type SwapRequest = {
  /** Names the card: the answer that suggested it, or an offer. */
  readonly id: string
  readonly suggestion: SwapSuggestion
  /** Only for an item: the text the person pasted, or the one of an offer. Never the AI's. */
  readonly itemText: string | null
  /** What each attribute point of the way gives; null while the person has not chosen. */
  readonly attribute: SwapAttribute | null
  /** False only asks what became of a card, without calculating. */
  readonly calculate: boolean
}

export type SwapRefusal =
  | Poe2EngineUnavailableReason
  | 'unreadable'
  | 'many'
  | 'cut'
  | 'unknown-skill'
  | 'which-skill'
  | 'skill-off'
  | 'unknown-support'
  | 'support-not-there'
  | 'already-there'
  | 'no-free-socket'
  | 'support-does-not-fit'
  | 'unknown-point'
  | 'which-point'
  | 'other-ascendancy'
  | 'ascendancy-full'
  | 'free-point'
  /** The file does not say for sure which of the two that share their places it is. */
  | 'ascendancy-unsure'
  /** The only way to it goes through a point the same swap gives back. */
  | 'needs-what-leaves'
  | 'point-taken'
  | 'point-not-taken'
  | 'unreachable-point'
  | 'no-item-text'
  | 'many-items'
  | 'unreadable-item'
  /** `name` has the lines with no certain English. */
  | 'lines-missed'
  | 'wrong-place'
  | 'build-not-supported'
  | 'attribute-missing'
  | 'stale'
  | 'numbers-differ'
  | 'not-saved'
  | 'changed-since'
  | 'too-old'
  | 'not-kept'

export type SwapPiece = {
  /** Only when it is not of the card's own kind: a step may change several things at once. */
  readonly kind?: SwapSuggestion['kind'] | 'rune' | 'anoint' | 'jewel' | 'attribute' | 'quality'
  readonly name: string
  /** Where it goes, in a card of several places: a skill of the build, or a place of its items. */
  readonly skill?: string
  readonly slot?: ItemSlot
  /** Of a skill gem, in percent. */
  readonly quality?: number
  /** What a point gives where the person picks the attribute. */
  readonly attribute?: SwapAttribute
  /** What it takes to make an anointment, by the game's own names. */
  readonly recipe?: readonly string[]
  /** Only an item has these. */
  readonly base?: string
  readonly rarity?: Poe2ItemRarity
  /** What the engine counts of it. */
  readonly lines?: readonly string[]
}

/** A number the engine did not give stays null, never zero. */
export type SwapNumbers = Readonly<Record<StatId, number | null>>

/** Signs that the main skill may play in another way, so the person is asked before. */
export type SwapFeel =
  | 'speed'
  | 'area'
  | 'duration'
  | 'skill-lost'
  | 'skill-new'
  | 'no-freeze-shock-ignite'

/** `by`: -0.1 is a tenth less; null when it is not a matter of how much. */
export type SwapFeelSign = { readonly sign: SwapFeel; readonly by: number | null }

export type SwapCard = {
  /** `step`: one of a plan, which may change things of several kinds. */
  readonly kind: SwapSuggestion['kind'] | 'step'
  readonly slot: ItemSlot | null
  /** The skill that changes, and its id in the conversation's marks. */
  readonly skill: { readonly name: string; readonly gem: string } | null
  readonly out: readonly SwapPiece[]
  readonly in: readonly SwapPiece[]
  readonly before: SwapNumbers
  readonly after: SwapNumbers
  readonly damage: {
    /** The build's total, only the main skill's, or the hits of every minion together. */
    readonly of: 'total' | 'main-skill' | 'all-minions'
    readonly skill: string
    readonly from: 'player' | 'minion' | 'mixed'
    /** False when the skill that changes is not in that number. */
    readonly countsSwap: boolean
    /** Only a part of it, or nothing the app can calculate. */
    readonly is?: 'part' | 'unknown'
  }
  /** The app's estimate of the explosion of Herald of Chayula, never added to the damage above, which is
   *  the attack's. Only when one of the two sides has it. */
  readonly explosion?: { readonly before: number; readonly after: number }
  /** How much more each use of the skill costs (0.2 = 20% more); null when it was not measured. */
  readonly manaCost: number | null
  /** Only in a step, which may touch more than one skill. */
  readonly manaCosts?: readonly { readonly skill: string; readonly by: number | null }[]
  /** What else gets worse, and only that; null when it was not measured. Like the two below,
   *  absent from a card kept by an earlier version. */
  readonly worse?: readonly SwapWorse[] | null
  /** How much damage the character takes before falling, everything counted. */
  readonly effectiveLife?: { readonly before: number | null; readonly after: number | null }
  /** Chaos damage does nothing to the build, so the card does not speak of it. */
  readonly chaosImmune?: boolean
  /** Supports whose effect the engine reads only in part, so the numbers may miss some of it. */
  readonly unread: readonly string[]
  /** What the character would be short of to use it; null when that is not known. */
  readonly lacks: Partial<Readonly<Record<SwapAttribute | 'spirit', number | null>>>
  /** The build's file marks no campaign reward of these numbers, so a small lack of one may not be one.
   *  Absent from a card kept by an earlier version. */
  readonly rewardsUncounted?: UncountedRewards
  /** The level the piece asks for (null when nothing tells it) and the character's. Null when
   *  there is nothing to say of it; absent from a card kept by an earlier version. */
  readonly level?: { readonly asks: number | null; readonly has: number } | null
  /** Only in a step: the places it touches, for the screen to light. */
  readonly places?: readonly HighlightTarget[]
  /** Absent from a card kept by an earlier version. */
  readonly feel?: readonly SwapFeelSign[]
  /** Too little to play in another way for. */
  readonly gainIsSmall?: boolean
  /** Only in a step: new points that count for one weapon set alone, so the person has to pick that
   *  set before taking them. They use the points of the set itself. */
  readonly onlyInSet?: { readonly set: 1 | 2; readonly points: readonly SwapPiece[] } | null
  readonly points: {
    readonly spent: number
    readonly back: number
    /** Points of the way where the person picks the attribute. */
    readonly attributes: number
    readonly attribute: SwapAttribute | null
    /** The one to show on the tree. */
    readonly node: number | null
    /** The trials' own points, counted apart; absent when the swap touches none. */
    readonly ascendancy?: {
      readonly spent: number
      readonly back: number
      /** How many the build has after it, of the most there are. */
      readonly total: number
      readonly most: number
      /** Points that ask for a choice inside, which the numbers do not count yet. */
      readonly choose: readonly string[]
    }
  } | null
}

export type SwapAnswer =
  /** `build` is the key of the one the card is about, so the window knows it from any other. */
  | { readonly status: 'ready'; readonly card: SwapCard; readonly build: string | null }
  | {
      readonly status: 'accepted'
      readonly card: SwapCard
      readonly undo: 'ready' | 'newer-first' | 'too-old'
      readonly build: string | null
    }
  | { readonly status: 'undone'; readonly card: SwapCard; readonly build: string | null }
  | {
      readonly status: 'refused'
      readonly reason: SwapRefusal
      readonly name?: string
      /** The point it is about, for the person to see on the tree. */
      readonly node?: number
    }

export type Poe2SwapApi = {
  check: (request: SwapRequest) => Promise<SwapAnswer>
  accept: (id: string) => Promise<SwapAnswer>
  undo: (id: string) => Promise<SwapAnswer>
  /** The window gave no card by itself, for the AI to know why. */
  refused: (id: string, reason: WindowRefusal) => Promise<void>
}

/** What is only known in the window. `worn-known`: there is no card, for the app knows their own piece. */
export const WINDOW_REFUSALS = [
  'no-build',
  'unreadable',
  'many',
  'cut',
  'no-item-text',
  'many-items',
  'unreadable-item',
  'worn-known'
] as const
export type WindowRefusal = (typeof WINDOW_REFUSALS)[number]

export function isSwapId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= SWAP_LIMITS.id && /^[\w:/.-]+$/.test(value)
}

/** A copy with only what a request has, or null. */
export function swapRequest(value: unknown): SwapRequest | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const {
    id,
    suggestion,
    itemText,
    attribute,
    calculate,
    ...rest
  }: Partial<Record<string, unknown>> = { ...value }
  const swap = swapSuggestion(suggestion)
  const chosen = SWAP_ATTRIBUTES.find((one) => one === attribute) ?? null
  if (
    Object.keys(rest).length > 0 ||
    !isSwapId(id) ||
    !swap ||
    (attribute !== null && !chosen) ||
    typeof calculate !== 'boolean' ||
    (itemText !== null &&
      (swap.kind !== 'item' ||
        typeof itemText !== 'string' ||
        itemText.length > SWAP_LIMITS.itemText ||
        itemText.includes('\0')))
  ) {
    return null
  }
  return { id, suggestion: swap, itemText, attribute: chosen, calculate }
}

/** The numbers that change, as the card rounds them. */
export function changedStats(
  card: Pick<SwapCard, 'before' | 'after' | 'chaosImmune'>
): readonly StatId[] {
  return STATS.filter(
    (stat) =>
      card.before[stat] !== card.after[stat] && !(stat === 'chaos' && card.chaosImmune === true)
  )
}
