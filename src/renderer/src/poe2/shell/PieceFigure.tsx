import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { ItemKind } from '../../../../shared/poe2/build/item-kinds'
import type { PictureKey } from '../../../../shared/poe2/game-pictures'
import type { PieceArt } from '../build/piece-art'
import { GamePicture } from '../pictures/GamePicture'
import { ItemImage, type ImageName } from './item-images'
import { Silhouette } from './Silhouette'

/** What is carved in a place with nothing in it. */
export const PLACE_KIND = {
  weapon: 'sword',
  offhand: 'shield',
  helmet: 'helmet',
  body: 'body',
  gloves: 'gloves',
  boots: 'boots',
  belt: 'belt',
  amulet: 'amulet',
  ring1: 'ring',
  ring2: 'ring',
  lifeFlask: 'lifeFlask',
  manaFlask: 'manaFlask',
  charm1: 'charm',
  charm2: 'charm',
  charm3: 'charm'
} as const satisfies Record<ItemSlot, ItemKind>

/** Our own drawing of the piece's kind; with nothing worn, the mark carved in the place. */
export function PlaceSilhouette(props: {
  slot: ItemSlot
  kind: ItemKind | null
  empty: boolean
}): React.JSX.Element {
  const { slot, kind, empty } = props
  return <Silhouette kind={(empty ? null : kind) ?? PLACE_KIND[slot]} carved={empty} />
}

/** The drawing of this very piece; `children`, ours of its kind, while there is none. */
export function PieceDrawing(props: {
  art: PieceArt
  children: React.ReactNode
}): React.JSX.Element {
  const { image, picture } = props.art
  return image ? (
    <ItemImage name={image} />
  ) : (
    <GamePicture of={picture}>{props.children}</GamePicture>
  )
}

/** The game's drawing of this very piece; else ours of its kind, with `words` under it. */
export function PieceFigure(props: {
  slot: ItemSlot
  image: ImageName | null
  picture?: PictureKey | null
  kind: ItemKind | null
  empty: boolean
  words?: React.ReactNode
}): React.JSX.Element {
  const { image, picture = null, words, ...place } = props
  return (
    <PieceDrawing art={{ image, picture }}>
      <PlaceSilhouette {...place} />
      {words}
    </PieceDrawing>
  )
}
