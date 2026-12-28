import type { ListedRange } from './listed-range'

/** What a value is of, when it is not of one item like the copied one. */
export type WorthOf = {
  /** Of the base alone: it says nothing of what the lines of the item add. */
  readonly ofBase?: true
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
