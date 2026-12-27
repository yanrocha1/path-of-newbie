import { describe, expect, it } from 'vitest'
import type { Poe2CompactTree } from '../tree'
import { anyPlaced, anyTree, dice, node, START, treeOf } from './random-sets.test-fixture'
import { changeTree } from './set-change'
import { backWith, putInOrder } from './set-order'
import {
  asHeld,
  countSets,
  placedAs,
  placedIn,
  put,
  standing,
  toGiveBack,
  toPut,
  unitsOf,
  without,
  type Placed,
  type PointIn,
  type SetId
} from './weapon-sets'

const looseIn = (tree: Poe2CompactTree, placed: Placed): readonly PointIn[] =>
  standing(tree, placed, [START]).loose

const MANY = Array.from({ length: 500 }, (_, seed) => seed + 1)

describe('the two sets of weapons', () => {
  it('counts one point of the levels for one in each set', () => {
    const sets: [number, SetId | 'both'][] = Array.from({ length: 64 }, (_, at) => [
      at,
      at < 42 ? 0 : at < 53 ? 1 : 2
    ])
    expect(countSets(new Map(sets))).toEqual({ every: 42, one: 11, two: 11, points: 53 })
    expect(countSets(new Map([[1, 'both']]))).toEqual({ every: 0, one: 1, two: 1, points: 1 })
    expect(
      countSets(
        new Map([
          [1, 0],
          [2, 1]
        ])
      )
    ).toEqual({ every: 1, one: 1, two: 0, points: 2 })
  })

  it('keeps a point of any weapon from hanging on one set', () => {
    const tree = treeOf([
      node(START, [], 'class-start'),
      node(2, [START]),
      node(3, [2]),
      node(4, [3])
    ])
    const loose = (two: SetId | 'both', three: SetId | 'both', four: SetId | 'both') =>
      looseIn(
        tree,
        new Map([
          [2, two],
          [3, three],
          [4, four]
        ])
      )
    expect(loose(0, 1, 1)).toEqual([])
    expect(loose(0, 1, 2)).toEqual([{ id: 4, set: 2 }])
    expect(loose(0, 1, 0)).toEqual([{ id: 4, set: 0 }])
    expect(loose('both', 0, 2)).toEqual([])
    expect(loose(1, 'both', 1)).toEqual([{ id: 3, set: 2 }])
  })

  it('gives back what hangs from a bridge before the bridge', () => {
    for (const seed of MANY) {
      const roll = dice(seed)
      const tree = anyTree(roll)
      let placed = anyPlaced(tree, roll, 12 + roll(25))
      const units = unitsOf(placed)
      const one = units[roll(units.length)]!
      const order = backWith({ tree, starts: new Set([START]) }, placed, one)
      expect(order.at(-1), `tree ${seed}`).toEqual(one)
      for (const step of order) {
        placed = without(placed, step)
        expect(looseIn(tree, placed), `tree ${seed}`).toEqual([])
      }
    }
  })

  it('goes from one tree to another with nothing loose and no point too many', () => {
    for (const seed of MANY) {
      const roll = dice(seed + 9000)
      const tree = anyTree(roll)
      const from = anyPlaced(tree, roll, roll(30))
      const to = anyPlaced(tree, roll, roll(35))
      const free = roll(4)
      const most = countSets(from).points + free
      const change = changeTree({ tree, starts: new Set([START]) }, from, to, free)
      let now = from
      const look = (): void => {
        expect(looseIn(tree, now), `tree ${seed}`).toEqual([])
      }
      const take = (steps: typeof change.now): void => {
        for (const step of steps) {
          const before = countSets(now).points
          for (const one of step.put) {
            now = put(now, one)
            look()
          }
          expect(countSets(now).points - before, `tree ${seed}`).toBe(step.points)
        }
      }
      for (const { back, bridge } of change.turns) {
        for (const one of back) {
          now = without(now, one)
          look()
        }
        take(bridge)
        expect(countSets(now).points).toBeLessThanOrEqual(most)
      }
      take(change.now)
      expect(countSets(now).points, `tree ${seed}`).toBeLessThanOrEqual(most)
      take(change.later)
      const wanted = asHeld({ tree, starts: new Set([START]) }, from, to)
      expect([...toPut(now, wanted), ...toGiveBack(now, wanted)], `tree ${seed}`).toEqual([])
    }
  })

  it('puts one in each set with the same point whenever both can be put', () => {
    for (const seed of MANY) {
      const roll = dice(seed + 20000)
      const tree = anyTree(roll)
      const to = anyPlaced(tree, roll, 30)
      const steps = putInOrder({ tree, starts: new Set([START]) }, new Map(), unitsOf(to))
      expect(
        steps.reduce((sum, { points }) => sum + points, 0),
        `tree ${seed}`
      ).toBe(countSets(to).points)
      expect(steps.flatMap((step) => step.put)).toHaveLength(unitsOf(to).length)
    }
  })

  it('reads the sets as the file has them, with the big ones always of all', () => {
    const tree = treeOf([
      node(START, [], 'class-start'),
      node(2, [START], 'keystone'),
      node(3, [2]),
      node(4, [3]),
      node(5, [4])
    ])
    const spec = {
      title: '',
      treeVersion: '',
      nodes: [START, 2, 3, 4, 5],
      weaponSet1Nodes: [2, 3, 4],
      weaponSet2Nodes: [4, 5],
      attributeOverrides: { str: [], dex: [], int: [] }
    } as unknown as Parameters<typeof placedIn>[1]
    const placed = placedIn(tree, spec)
    expect([...placed]).toEqual([
      [2, 0],
      [3, 1],
      [4, 'both'],
      [5, 2]
    ])
    // Two lines of the log for the same point are still one point of the levels.
    expect(countSets(placedAs(tree, [2, 4, 4], [placed]))).toMatchObject({ points: 2 })
  })
})
