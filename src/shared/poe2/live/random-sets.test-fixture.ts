// Trees and people drawn by lot, for the tests of the two sets of weapons.
import type { Poe2CompactTree, Poe2TreeNode } from '../tree'
import { put, standing, type Placed, type SetId } from './weapon-sets'

export const START = 1

/** The same numbers every time, so a tree that fails can be looked at again. */
export function dice(seed: number): (below: number) => number {
  let at = seed * 2654435761
  return (below) => {
    at = Math.imul(at ^ (at >>> 15), 2246822519) + 0x9e3779b9
    return ((at ^ (at >>> 13)) >>> 0) % below
  }
}

export function node(
  id: number,
  edges: number[],
  kind: Poe2TreeNode['kind'] = 'small'
): Poe2TreeNode {
  return { id, x: id, y: 0, kind, name: `Point ${id}`, stats: [], edges }
}

export const treeOf = (nodes: readonly Poe2TreeNode[]): Poe2CompactTree => ({
  schemaVersion: 1,
  version: 'test',
  source: 'test',
  bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
  nodes: Object.fromEntries(nodes.map((one) => [one.id, one]))
})

/** Long arms, a few of them closed in rings, with some big points. */
export function anyTree(roll: (below: number) => number): Poe2CompactTree {
  const nodes = [node(START, [], 'class-start')]
  const size = 25 + roll(50)
  for (let id = 2; id <= size; id += 1) {
    const near = roll(4) === 0 ? 1 + roll(id - 1) : Math.max(1, id - 1 - roll(3))
    const ring = roll(6) === 0 ? [1 + roll(id - 1)] : []
    nodes.push(node(id, [near, ...ring], roll(5) === 0 ? 'notable' : 'small'))
  }
  return treeOf(nodes)
}

/** Grown as a person would: each point beside what is there. */
export function anyPlaced(
  tree: Poe2CompactTree,
  roll: (below: number) => number,
  size: number
): Placed {
  let placed: Placed = new Map()
  for (let turn = 0; turn < size; turn += 1) {
    const stands = standing(tree, placed, [START])
    const can = Object.values(tree.nodes)
      .filter(({ id }) => id !== START)
      .flatMap(({ id }) => ([0, 0, 1, 2] as SetId[]).map((set) => ({ id, set })))
      .filter((one) => {
        const held = placed.get(one.id)
        const isFree = held === undefined || (held !== 'both' && held !== 0 && one.set !== 0)
        return isFree && held !== one.set && stands.canHold(one)
      })
    if (can.length > 0) {
      placed = put(placed, can[roll(can.length)]!)
    }
  }
  return placed
}
