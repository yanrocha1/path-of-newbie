import type { Poe2TreeSpec, PointAttribute } from '../../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { countSets, hasSets, placedIn } from '../../../../shared/poe2/live/weapon-sets'
import { ANY_ATTRIBUTE } from '../game-tip/point-tip'
import { passivesOf } from '../playing/count-points'
import { markedIds, type TreePoint, type TreeScene } from './tree-scene'

export type TreeSummary = {
  /** As the game counts them: neither where the tree begins nor the ascendancy's. */
  points: number
  ascendancy: number
  attributes: { all: number; int: number; dex: number; str: number }
  /** The build's named points, the strongest first. */
  named: readonly TreePoint[]
  /** Points of the file our drawing does not have. */
  missing: number
}

const NAMED = ['keystone', 'notable'] as const

export function summarise(
  spec: Poe2TreeSpec,
  scene: TreeScene,
  /** In the game's own English, which says what lets the person choose. */
  tree: Poe2CompactTree
): TreeSummary {
  const ids = markedIds(spec)
  const free = new Set(
    Object.values(tree.nodes).flatMap(({ id, stats }) =>
      stats.some((line) => ANY_ATTRIBUTE.test(line)) ? id : []
    )
  )
  const ofAttribute = scene.marked.filter(({ node }) => free.has(node.id))
  const giving = (name: PointAttribute): number =>
    ofAttribute.filter(({ attribute }) => attribute === name).length
  return {
    points: hasSets(spec) ? countSets(placedIn(tree, spec)).points : passivesOf(tree, ids).length,
    ascendancy: scene.marked.filter(
      ({ node }) => node.ascendancy !== undefined && node.kind !== 'ascendancy-start'
    ).length,
    attributes: {
      all: ofAttribute.length,
      int: giving('int'),
      dex: giving('dex'),
      str: giving('str')
    },
    named: NAMED.flatMap((kind) =>
      scene.marked
        .filter(({ node }) => node.kind === kind)
        .sort((a, b) => a.node.name.localeCompare(b.node.name))
    ),
    missing: [...ids].filter((id) => !scene.byId.has(id)).length
  }
}
