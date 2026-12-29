import { stateOf } from '../scene-cells'
import type { TreePoint } from '../tree-scene'
import type { Shown } from './draw-words'
import { isInside, toScreen } from './word-room'
import type { Spot } from './words-kept'

/** How many more each time it is twice as near as it opened. */
const MORE = 16
/** One name for each part of the tree: how far its neighbours are, on the screen. */
const PARTS = { x: 170, y: 84 }

const weightOf = (point: TreePoint): number =>
  (point.node.kind === 'keystone' ? 6 : 0) +
  (point.node.ascendancy ? 1 : 0) +
  Math.min(3, point.node.stats.length) +
  { next: 9, on: 4, later: 2, off: 0 }[stateOf(point)]

/** None as the map opens. From nearer one big point of each part of the tree, the most important
 *  first, and more of them each time. */
export function writeNear(asked: Shown, write: (point: TreePoint) => boolean): void {
  const { scene, camera, kept, only, look } = asked
  const isNear = camera.scale >= look.restFrom
  const points = only ?? scene.points
  const most = Math.round(MORE * Math.log2(camera.scale / kept.opened))
  const shown: Spot[] = []
  const wanted = points
    .filter(
      (point) =>
        !((look.saysNext || kept.said === point.node.id) && look.isNext(point)) &&
        (isNear || point.marked) &&
        look.isBig(point) &&
        point.node.name
    )
    .map((point) => ({ point, ...toScreen(asked, point) }))
    .filter((at) => isInside({ ...at, halfWide: 0, halfTall: 0 }, asked))
    .sort((a, b) => weightOf(b.point) - weightOf(a.point) || a.point.node.id - b.point.node.id)
  for (const { point, x, y } of wanted) {
    if (shown.length >= most) {
      return
    }
    const isCrowded = shown.some(
      (one) => Math.abs(one.x - x) < PARTS.x && Math.abs(one.y - y) < PARTS.y
    )
    if (!isCrowded && write(point)) {
      shown.push({ x, y })
    }
  }
}
