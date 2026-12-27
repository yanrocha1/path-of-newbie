import { expect, it } from 'vitest'
import type { Poe2CompactTree, Poe2TreeNodeKind } from '../../../../shared/poe2/tree'
import { countPoints } from './count-points'

/** 1 start ─ 10 ─ 11 ─ [12] ─ 13 ─ [14], with 30 beside 12, and 50 in an ascendancy. */
const node = (id: number, kind: Poe2TreeNodeKind, edges: number[], ascendancy?: string) => ({
  [id]: { id, x: id, y: 0, kind, name: '', stats: [], edges, ...(ascendancy ? { ascendancy } : {}) }
})
const tree: Poe2CompactTree = {
  schemaVersion: 1,
  version: 'invented',
  source: 'invented',
  bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  nodes: {
    ...node(1, 'class-start', [10, 5]),
    ...node(5, 'ascendancy-start', [50], 'Invented'),
    ...node(10, 'small', [11]),
    ...node(11, 'small', [12]),
    ...node(12, 'notable', [13, 30]),
    ...node(13, 'small', [14]),
    ...node(14, 'notable', []),
    ...node(30, 'small', []),
    ...node(50, 'small', [], 'Invented')
  }
}
const stages = [
  { level: 5, points: [12, 11, 10, 1, 50] },
  { level: 20, points: [14, 13, 12, 11, 10, 1, 5, 50] }
]

it('counts the passive tree alone, up to the end of the build', () => {
  expect(countPoints(tree, stages, [1, 10, 11, 50])).toEqual({ count: 2, total: 5 })
})
