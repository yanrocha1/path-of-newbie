import type { CopiedKind } from '../copied-item/item-text'
import { lineWorth } from './line-worth'

export type LinePiece = CopiedKind | 'tablet' | 'waystone' | 'relic'

export type LineToWeigh = {
  /** As `readLine` gives it, with or without the ending the site adds, such as "(local)". */
  readonly shape: string
  /** Null when the app does not know the piece. */
  readonly kind: LinePiece | null
  /** The mean of its numbers; zero or null for a line without any. */
  readonly value: number | null
  /** The one the game writes: 1 is the best. */
  readonly tier?: number | null
  readonly isFractured?: boolean
}

export type LineImportance = {
  /** In the scale of `line-worth.ts`: from 0 to a little over 6. */
  readonly worth: number
  /** Rare, of a special set, or not known: never to be let go from a search. */
  readonly isSpecial: boolean
  readonly isKnown: boolean
}

/** At least as much as levels of all skills, the most of a common line. */
const SPECIAL = 6
/** What `lineWorth` gives to a line it does not know. */
const NOT_LISTED = 0.8
const WORTH_NOTHING =
  /(?:accuracy|stun|light radius|attribute requirements|thorns|per enemy killed|per enemy hit|leech|regeneration|armour break|presence area)/

/** How much a line makes the price of a piece. What is not known weighs the most: too little is the worst
 *  mistake, since the item would be sold for less. */
export function lineImportance({ shape, value }: LineToWeigh): LineImportance {
  if (lineWorth(shape, Infinity) !== NOT_LISTED) {
    return { worth: lineWorth(shape, value ?? 0), isSpecial: false, isKnown: true }
  }
  return WORTH_NOTHING.test(shape)
    ? { worth: 0.5, isSpecial: false, isKnown: true }
    : { worth: SPECIAL, isSpecial: true, isKnown: false }
}
