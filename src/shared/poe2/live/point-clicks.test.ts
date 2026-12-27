import { expect, it } from 'vitest'
import type { Poe2CompactTree, Poe2TreeNode } from '../tree'
import { nextPoint } from './next-point'
import { heldWithout, supposedFrom, wayUpTo } from './point-clicks'

/** 1 is where the class begins: 1-10-11-12(notable)-13, 10-20-21, and a loop 13-14-11. The ascendancy is
 *  90-91-92. */
const node = (
  id: number,
  edges: readonly number[],
  more: Partial<Poe2TreeNode> = {}
): Poe2TreeNode =>
  ({ id, name: `${id}`, kind: 'small', stats: [], edges, x: id, y: 0, ...more }) as Poe2TreeNode
const inner = { ascendancy: 'Lich' }
const NODES = [
  node(1, [10], { kind: 'class-start' }),
  node(10, [11, 20]),
  node(11, [12]),
  node(12, [13], { kind: 'notable' }),
  node(13, [14]),
  node(14, [11]),
  node(20, [21]),
  node(21, []),
  node(90, [91], { kind: 'ascendancy-start', ...inner }),
  node(91, [92], inner),
  node(92, [], inner)
]
const tree = {
  version: '0_5',
  nodes: Object.fromEntries(
    NODES.map((one) => {
      const back = NODES.filter(({ edges }) => edges.includes(one.id)).map(({ id }) => id)
      return [String(one.id), { ...one, edges: [...one.edges, ...back] }]
    })
  )
} as unknown as Poe2CompactTree
const BUILD = [10, 11, 12, 13, 14, 20, 21, 91, 92]
const up = (id: number, held: readonly number[], named = held): readonly number[] =>
  wayUpTo(id, { tree, held, named, way: [11, 12, 20, 21, 13, 14, 91, 92], build: [BUILD] })

it('takes with a point only those that lead to it', () => {
  expect(up(11, [10])).toEqual([11])
  expect(up(12, [10])).toEqual([11, 12])
  // The other branch comes earlier in the order, and does not lead there.
  expect(up(13, [10])).toEqual([11, 12, 13])
  expect(up(21, [10])).toEqual([20, 21])
  expect(up(10, [])).toEqual([10])
  expect(up(92, [10])).toEqual([91, 92])
  expect(up(12, [10, 11, 12])).toEqual([])
})

it('takes the supposed points on the way for the very ones', () => {
  expect(up(12, [10, 11, 20], [10])).toEqual([11, 12])
  expect(up(11, [10, 11, 20], [10])).toEqual([11])
})

it('lets go of what hung only from the point, and of nothing else', () => {
  const without = (id: number, held: readonly number[]): readonly number[] =>
    heldWithout(id, { tree, held })
  expect(without(11, [10, 11, 12, 20])).toEqual([11, 12])
  // 13 is still held by the other side of the loop.
  expect(without(12, [10, 11, 12, 13, 14])).toEqual([12])
  expect(without(10, [10, 11, 20, 91])).toEqual([10, 11, 20])
  expect(without(91, [10, 91, 92])).toEqual([91, 92])
  expect(without(21, [10])).toEqual([])
  // One far from the rest was never held by it.
  expect(without(10, [10, 13])).toEqual([10])
})

it('makes the point let go the next one again, the last one first', () => {
  const next = (has: readonly number[], first: readonly number[]): number | undefined =>
    nextPoint({
      tree,
      has: new Set([1, ...has]),
      missing: new Set(BUILD.filter((id) => !has.includes(id))),
      level: 10,
      plan: null,
      first
    }).next?.point
  expect(next([10], [])).toBe(11)
  expect(next([10], [20])).toBe(20)
  expect(next([10], [21, 20])).toBe(20)
  expect(next([10, 20], [21, 11])).toBe(21)
})

it('never supposes that the person has a point they just let go', () => {
  const from = (dropped: readonly number[]): readonly number[] =>
    supposedFrom([11, 12, 13, 20, 21], { tree, held: [10], dropped })
  expect(from([])).toEqual([11, 12, 13, 20, 21])
  expect(from([11])).toEqual([20, 21, 12, 13])
})

it('leads to a point by the stage that has it, and not by a shorter way of another one', () => {
  const early = [10, 11, 14, 13]
  const late = [10, 11, 12, 13]
  const to = (build: readonly (readonly number[])[]): readonly number[] =>
    wayUpTo(13, { tree, held: [10], named: [10], way: [], build })
  expect(to([late, early])).toEqual([11, 12, 13])
  expect(to([early, late])).toEqual([11, 14, 13])
})
