import { expect, it } from 'vitest'
import type { AtlasNode, AtlasTree } from '../../../../shared/poe2/atlas'
import { atlasNear } from './atlas-near'

const node = (place: number): AtlasNode =>
  ({ id: place, x: place * 10, y: 0, point: 'normal', edges: [] }) as unknown as AtlasNode
const nodes = Object.fromEntries(
  Array.from({ length: 300 }, (_, place) => [String(place), node(place)])
)
const tree = { nodes, language: 'en' } as unknown as AtlasTree
const words = {
  pointTitle: ({ id }: AtlasNode, n?: number) => `p${id} ${n ?? '-'}`,
  effectLines: () => ['gives it']
}
const atlas: Parameters<typeof atlasNear>[0] = {
  tree,
  next: nodes[100]!,
  left: [100, 101, 290],
  placed: [99, 3],
  numbers: new Map([
    [100, 1],
    [101, 2],
    [290, 3]
  ])
}

it('sends only the points around the next one, and of the route what is among them', () => {
  const near = atlasNear(atlas, words)!
  expect(near.points).toHaveLength(60)
  expect(near.points.every(({ x }) => Math.abs(x - 1000) <= 300)).toBe(true)
  expect(near).toMatchObject({ next: 100, name: 'p100 1', line: 'gives it', left: 3 })
  expect(near.placed).toEqual([99])
  expect(near.ahead).toEqual([
    { id: 100, n: 1 },
    { id: 101, n: 2 }
  ])
})

it('is nothing when no point is left', () => {
  expect(atlasNear({ ...atlas, next: undefined }, words)).toBeNull()
})
