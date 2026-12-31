import type { SwapCard, SwapPiece } from './index'

/** The change that says the most of a step. The engine puts the big points first and the way to them
 *  last, and an attribute is only ever the way. */
export const mainPiece = (card: SwapCard): SwapPiece | undefined => {
  const isWay = ({ kind }: SwapPiece): boolean => kind === 'point' || kind === 'attribute'
  return (
    card.in.find((piece) => !isWay(piece)) ??
    card.in.find(({ kind }) => kind === 'point') ??
    card.in[0] ??
    card.out[0]
  )
}
