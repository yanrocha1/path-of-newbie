import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { piecePicture } from '../build/item-look'
import { GamePicture } from '../pictures/GamePicture'
import { Icon } from '../shell/Icon'
import { imageNamed, ItemImage } from '../shell/item-images'
import { ItemIcon } from '../shell/ItemIcon'
import { aboutIcon, aboutPicture } from './about-words'

export function Drawing({
  head,
  about
}: Pick<CopiedItemCard, 'head'> & {
  about?: CopiedItemCard['about'] | undefined
}): React.JSX.Element {
  const { name, base, kind, rarity } = head
  // A unique has a drawing of its own, and we never show another item's.
  const drawn = rarity === 'unique' ? null : imageNamed(base ?? name ?? '')
  return (
    <span className="copied-image" data-rarity={rarity} data-kind={kind ?? undefined}>
      {drawn ? (
        <ItemImage name={drawn} />
      ) : (
        <GamePicture
          of={
            (about && aboutPicture(about, head)) ??
            piecePicture({ isUnique: rarity === 'unique', name, base })
          }
        >
          {kind ? (
            <ItemIcon kind={kind} size={28} />
          ) : (
            <Icon name={about ? aboutIcon(about) : 'build'} size={28} />
          )}
        </GamePicture>
      )}
    </span>
  )
}
