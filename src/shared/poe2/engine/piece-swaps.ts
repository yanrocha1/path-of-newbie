import type { Poe2Attributes } from './asks'
export type Poe2ItemSwapParams = {
  readonly slot: string
  readonly itemId?: number
  readonly raw?: string
}

/** Several at once: the numbers are worked out only with all of them on. */
/** Where the points of "+5 to any attribute" go when nobody told, so that all that is worn is met. */
export type Poe2AttributeFit = {
  /** What is on is on the person: the game already let them use it. */
  readonly isWorn: boolean
  /** The pieces of the other set of weapons, which have to be met too. */
  readonly others: readonly string[]
  /** How much what the person read in the game was over what the app adds up. */
  readonly beyond?: Poe2Attributes
  /** The points already counted in `beyond`. */
  readonly counted?: readonly number[]
}

export type Poe2FittedAttributes = {
  /** Points of any attribute whose choice is an estimate. */
  readonly free: number
  /** Without those points. */
  readonly fixed: Poe2Attributes
}

export type Poe2PiecesToWear = {
  readonly items: readonly { readonly slot: string; readonly raw: string }[]
}
