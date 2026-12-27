import type { AttributeId } from '../build/more-numbers'
import { gemLook, gemPicture } from '../build/gem-look'
import { GamePicture } from '../pictures/GamePicture'
import { ICON_SHAPES } from './icon-shapes'
import { ItemImage, type ImageName } from './item-images'
import '../styles/poe2-gems.css'

type Cut = { readonly edge: string; readonly table: string }

/** One cut for each attribute, so the colour is not the only thing that tells them apart. Each is the
 *  left half; the right one mirrors it. */
const CUTS: Record<AttributeId | 'none', Cut> = {
  strength: {
    edge: 'M32 3L13 9L5 25V40L13 55L32 61Z',
    table: 'M32 13L19 17L14 28V37L19 47L32 51Z'
  },
  dexterity: {
    edge: 'M32 2L14 17L8 33L15 49L32 62Z',
    table: 'M32 13L21 23L17 33L22 43L32 51Z'
  },
  intelligence: { edge: 'M32 2L3 32L32 62Z', table: 'M32 13L14 32L32 51Z' },
  none: { edge: 'M32 5L9 14V50L32 59Z', table: 'M32 14L17 20V44L32 50Z' }
}
const MIRROR = 'matrix(-1 0 0 1 64 0)'

/** The game's picture of this very gem; without one, a stone cut and coloured by its attribute, with
 *  what it is about engraved. Decorative: the name goes beside it. */
export function GemStone(props: {
  name: string
  image: ImageName | null
  support?: boolean
}): React.JSX.Element {
  const { name, image, support = false } = props
  const { attribute, about } = gemLook(name)
  const { edge, table } = CUTS[attribute ?? 'none']
  return (
    <span className={`gem-stone ${support ? 'support' : ''}`} data-attribute={attribute ?? 'none'}>
      {image ? (
        <ItemImage name={image} />
      ) : (
        <GamePicture of={gemPicture(name)}>
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <path className="edge" d={edge} />
            <path className="edge far" d={edge} transform={MIRROR} />
            <path className="table" d={table} />
            <path className="table far" d={table} transform={MIRROR} />
            <path
              className="about"
              d={ICON_SHAPES[about].line}
              transform="translate(18.5 18.5) scale(1.125)"
            />
          </svg>
        </GamePicture>
      )}
    </span>
  )
}
