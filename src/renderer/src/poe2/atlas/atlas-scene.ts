import type { AtlasTree } from '../../../../shared/poe2/atlas'
import { boxOf, placePoints, sceneOf, type TreePoint, type TreeScene } from '../tree/tree-scene'

/** How many of the next points have their number on the map: more is a heap of numbers. The others
 *  say it in their hint. */
export const NUMBERED = 8

/** The widest and tallest a tree can be, in its own units, and still show its icons whole in the
 *  smallest map. The trees of the game fit; an Atlas file of the person may not. */
const WHOLE = { width: 3400, height: 4100 }
const AHEAD = 12
const BEHIND = 4

/** The tree's own drawing with the Atlas in it: what is placed, and what a plan still asks for. */
export function buildAtlasScene(
  tree: AtlasTree,
  placed: readonly number[],
  left: readonly number[],
  nextCount: number,
  /** Which point of the route each one is. */
  numbers: ReadonlyMap<number, number> = new Map()
): TreeScene {
  const next = new Set(left.slice(0, nextCount))
  const later = new Set(left.slice(nextCount))
  const numbered = new Set(left.filter((id) => numbers.has(id)).slice(0, NUMBERED))
  const points = placePoints(tree, new Set([...tree.starts, ...placed]), null).map(
    (point): TreePoint => {
      const { id } = point.node
      const planned = next.has(id) ? 'next' : later.has(id) ? 'later' : undefined
      const icon = tree.nodes[String(id)]?.icon
      // Along a route each name comes in its hint: all of them at once would cover the numbers.
      const isQuiet = numbers.size > 0 && !numbered.has(id)
      return {
        ...point,
        ...(isQuiet ? { node: { ...point.node, name: '' } } : {}),
        ...(planned ? { planned } : {}),
        ...(numbered.has(id) ? { order: numbers.get(id) } : {}),
        ...(icon ? { icon: `atlas/${icon}` } : {})
      }
    }
  )
  const scene = sceneOf(points, tree.bends, tree.icon ? { emblem: tree.icon } : {})
  const { minX, maxX, minY, maxY } = scene.all
  if (maxX - minX <= WHOLE.width && maxY - minY <= WHOLE.height) {
    return { ...scene, used: scene.all }
  }
  // Too large to be read whole: it opens where the person is in it.
  const near = new Set([...left.slice(0, AHEAD), ...placed.slice(-BEHIND), ...tree.starts])
  return left.length > 0
    ? { ...scene, used: boxOf(points.filter(({ node }) => near.has(node.id))) }
    : scene
}
