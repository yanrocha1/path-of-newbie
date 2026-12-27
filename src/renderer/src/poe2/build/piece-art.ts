import type { OwnPieces } from '../../../../shared/poe2/live'
import type { PictureKey } from '../../../../shared/poe2/game-pictures'
import { imageNamed, type ImageName } from '../shell/item-images'
import { piecePicture } from './item-look'

/** The drawing in the app, or else the game's own picture, which may still have to come. */
export type PieceArt = { readonly image: ImageName | null; readonly picture: PictureKey | null }

export const NO_ART: PieceArt = { image: null, picture: null }

const BASE = 'base:'

/** By the English names. The base may come inside the name, with a magic item's affixes around it. */
export function pieceArt(piece: Parameters<typeof piecePicture>[0]): PieceArt {
  const picture = piecePicture(piece)
  return {
    // A unique has a drawing of its own, and we never show another item's.
    image: picture?.startsWith(BASE) ? imageNamed(picture.slice(BASE.length)) : null,
    picture
  }
}

export const ownArt = (
  piece: Pick<OwnPieces['worn'][number], 'name' | 'base' | 'rarity'>
): PieceArt => pieceArt({ isUnique: piece.rarity === 'unique', name: piece.name, base: piece.base })
