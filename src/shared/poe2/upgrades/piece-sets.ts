import type { Poe2PlanPiece } from '../engine/plan-pieces'

/** One candidate in one of the places it fits. */
export type PieceOption = Poe2PlanPiece & { readonly candidate: number; readonly price: number }

/** What to wear at the same time: one piece for each place, and each candidate only once. */
export type PieceSet = readonly PieceOption[]

export const priceOf = (set: PieceSet): number => set.reduce((sum, { price }) => sum + price, 0)

const withPiece = (set: PieceSet, piece: PieceOption): PieceSet => [
  ...set.filter((one) => one.slot !== piece.slot && one.candidate !== piece.candidate),
  piece
]

/** Every set one change away: a piece in, a piece out, or one in the place of another. */
export function piecesNear(
  options: readonly PieceOption[],
  set: PieceSet,
  budget: number
): readonly PieceSet[] {
  return [
    ...set.map((piece) => set.filter((one) => one !== piece)),
    ...options.filter((option) => !set.includes(option)).map((option) => withPiece(set, option))
  ].filter((one) => priceOf(one) <= budget)
}

/** Every two options that fit together: one may pay for what the other takes away. */
export function piecePairs(options: readonly PieceOption[], budget: number): readonly PieceSet[] {
  return options
    .flatMap((first, at) => options.slice(at + 1).map((second) => withPiece([first], second)))
    .filter((pair) => pair.length === 2 && priceOf(pair) <= budget)
}
