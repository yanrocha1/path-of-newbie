import { GameArtImage, useGameArt } from '../art/game-art/GameArtImage'
import { hasGameArt } from '../art/game-art/game-art'
import { Icon } from '../shell/Icon'

/** The drawing of a point outside the map; the stylesheet gives its size. Without one, the symbol of
 *  the tree. */
export function PointArt(props: { icon: string | undefined; big?: boolean }): React.JSX.Element {
  useGameArt()
  const art = { kind: 'icon', name: props.icon ?? '' } as const
  return (
    <span className="mr-art">
      {props.icon && hasGameArt(art) ? (
        <GameArtImage layers={[{ art, fill: 1.08 }]} size={props.big ? 84 : 36} />
      ) : (
        <Icon name="tree" />
      )}
    </span>
  )
}
