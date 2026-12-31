import type { SwapPiece } from '../../../../shared/poe2/swap'
import type { GameWords, NameKind } from '../../../../shared/poe2/game-language'
import { rarityLook } from '../build/item-look'
import type { TipSubject } from '../game-tip/tip-view'

export type PieceKind = NonNullable<SwapPiece['kind']>

const NAME_KIND: Record<PieceKind, NameKind> = {
  support: 'gems',
  quality: 'gems',
  item: 'bases',
  jewel: 'bases',
  rune: 'bases',
  point: 'points',
  anoint: 'points',
  attribute: 'points'
}

/** The piece's name in the person's game. The card keeps the English one: the engine goes by it. */
export function pieceName({ name, rarity }: SwapPiece, kind: PieceKind, words: GameWords): string {
  return rarity === 'RARE'
    ? name
    : words.name(rarity && rarityLook(rarity) === 'unique' ? 'uniques' : NAME_KIND[kind], name)
}

/** An item's worn copy says more than the card, when it is that same one. */
export function pieceTip(
  piece: SwapPiece,
  kind: PieceKind,
  worn: TipSubject | null
): TipSubject | null {
  if (kind === 'support' || kind === 'quality') {
    return { kind: 'gem', name: piece.name }
  }
  if (kind !== 'item' && kind !== 'jewel') {
    return null
  }
  if (worn?.kind === 'item' && worn.item.name === piece.name && worn.item.base === piece.base) {
    return worn
  }
  const lines = piece.lines ?? []
  return {
    kind: 'item',
    item: {
      id: piece.name,
      name: piece.name,
      base: piece.base ?? piece.name,
      rarity: piece.rarity ?? 'NORMAL',
      itemLevel: null,
      levelReq: null,
      quality: null,
      corrupted: false,
      enchantLines: [],
      runeLines: [],
      implicitLines: [],
      explicitLines: lines,
      lines
    }
  }
}
