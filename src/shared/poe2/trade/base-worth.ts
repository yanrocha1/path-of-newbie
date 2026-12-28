import type { Listed, ListedRange } from './listed-range'

export type PiledListed = Listed & {
  /** How many are sold together for that. */
  readonly pile?: number
}

/** What a value is of, when it is not of one item like the copied one. */
export type WorthOf = {
  /** Of the base alone: it says nothing of what the lines of the item add. */
  readonly ofBase?: true
  /** Of so many of it together. */
  readonly pile?: number
}

/** The price of the base alone. The item may be worth more, so it is never one to list it for. */
export function asBase({
  sale: _none,
  glut: _cheap,
  ...range
}: ListedRange): ListedRange & WorthOf {
  const isBlind = range.why === 'unknown-mod'
  return { ...range, trust: 'low', why: isBlind ? range.why : 'without-one', ofBase: true }
}

/** What each ad asks, for as many as the person has. */
export const forPile = (listed: readonly PiledListed[], pile: number): readonly Listed[] =>
  listed.map(({ pile: together = 1, ...one }) => ({
    ...one,
    amount: (one.amount * pile) / together
  }))
