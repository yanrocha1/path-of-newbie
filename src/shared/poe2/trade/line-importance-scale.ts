import type { CopiedKind } from '../copied-item/item-text'

export type LinePiece = CopiedKind | 'tablet' | 'waystone' | 'relic'

/** What people pay for each line, by the piece it is on. The reasons and how sure each one is are in
 *  docs/path-of-newbie/dados/PESO-DAS-LINHAS.md. */
export type WeightRule = {
  /** On any piece that is worn when there is none. */
  readonly on?: readonly LinePiece[]
  readonly line: RegExp
  readonly weight: number
  /** The value from which more of it pays no more, when it is below the best that the piece may have. */
  readonly top?: number
}

/** It moves the price by itself. */
export const ALONE = 6
/** The second line that makes the price jump. */
export const STRONG = 4
/** Worth paying for beside a better one. */
export const BESIDE = 2.5
export const SMALL = 1.2
export const LITTLE = 0.8
export const NOTHING = 0.2

const ONE_HAND: readonly LinePiece[] = ['mace', 'axe', 'sword', 'spear', 'flail', 'claw', 'dagger']
const TWO_HANDS: readonly LinePiece[] = [
  'quarterstaff',
  'twoHandMace',
  'twoHandAxe',
  'twoHandSword',
  'bow',
  'crossbow',
  'talisman',
  'trap'
]
export const HITS: readonly LinePiece[] = [...ONE_HAND, ...TWO_HANDS]
export const CASTS: readonly LinePiece[] = ['wand', 'staff', 'focus']
export const JEWEL: readonly LinePiece[] = ['jewel']
export const SCEPTRE: readonly LinePiece[] = ['sceptre']
export const FLASKS: readonly LinePiece[] = ['lifeFlask', 'manaFlask']
export const CHARM: readonly LinePiece[] = ['charm']
export const OF_MAPS: readonly LinePiece[] = ['tablet', 'waystone']
export const TABLET: readonly LinePiece[] = ['tablet']
export const RELIC: readonly LinePiece[] = ['relic']

export const on =
  (pieces: readonly LinePiece[] | undefined) =>
  (weight: number, line: RegExp, top?: number): WeightRule => ({
    ...(pieces && { on: pieces }),
    line,
    weight,
    ...(top !== undefined && { top })
  })
export const any = on(undefined)
