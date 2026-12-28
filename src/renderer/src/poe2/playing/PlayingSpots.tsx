import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import type { TipSubject } from '../game-tip/tip-view'
import type { Poe2Texts } from '../i18n/texts'
import { handPress, type PointClicks } from '../tree/PointClicks'
import type { TreePoint } from '../tree/tree-scene'
import { PlayingSpot } from './PlayingSpot'
import { pointName } from './point-name'

/** The numbers over the tree: the next points, or what to give back while the person looks at that. */
export function PlayingSpots(props: {
  numbered: readonly TreePoint[]
  path: PlayingTree
  isBack: boolean
  isResting?: boolean
  clicks: PointClicks
  tipOf: (point: TreePoint) => TipSubject | null
  canvas: React.RefObject<HTMLCanvasElement | null>
  /** By point: the map puts each in its place. */
  spots: Map<number, HTMLElement>
  /** The next point is under the mouse or the keyboard: the order of the others shows. */
  onOrder: (isShown: boolean) => void
  texts: Poe2Texts
}): React.JSX.Element {
  const { numbered, path, isBack, clicks, canvas, spots, texts } = props
  const { t } = texts
  const setName = ({ set }: TreePoint): string | null =>
    set ? t(set === 'both' ? 'setInBoth' : 'setOnlyInBuild', { n: set === 'both' ? 0 : set }) : null
  const lookOf = (place: number): string =>
    isBack
      ? 'pl-spot back'
      : place === 0
        ? props.isResting
          ? 'pl-spot now resting'
          : 'pl-spot now'
        : 'pl-spot'
  return (
    <>
      {numbered
        .map((point, place) => {
          const { id } = point.node
          const values = { n: place + 1, name: pointName(texts, point.node, path.attributes) }
          return (
            <PlayingSpot
              key={id}
              className={lookOf(place)}
              id={id}
              number={place + 1}
              set={point.set}
              said={[t(isBack ? 'setBackAt' : 'playMarkTake', values), setName(point)]
                .filter(Boolean)
                .join('. ')}
              tip={props.tipOf(point)}
              canvas={canvas}
              onOver={place === 0 && !isBack ? props.onOrder : undefined}
              keep={(element) => {
                if (element) {
                  spots.set(id, element)
                } else {
                  spots.delete(id)
                }
              }}
              onPress={(event) => {
                const isKey = event.detail === 0
                const click = isBack ? clicks.on(point) : 'take'
                if (!click) {
                  return
                }
                clicks.press(point, click, isKey ? null : handPress(event))
                if (isKey) {
                  // Once pressed it goes away, and the keyboard with it.
                  canvas.current?.focus({ preventScroll: true })
                }
              }}
            />
          )
        })
        .toReversed()}
    </>
  )
}
