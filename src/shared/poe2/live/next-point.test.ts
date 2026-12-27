import { expect, it } from 'vitest'
import type { Poe2PlannedPoint, Poe2PlannerPlan } from '../build'
import type { Poe2CompactTree, Poe2TreeNode } from '../tree'
import { nextPoint } from './next-point'

/** 1 is where it begins: 1-2-3-4 and 1-5-6; 4 and 6 have names, and 9 is of an ascendancy. */
const EDGES: Record<number, number[]> = { 1: [2, 5, 9], 2: [1, 3], 3: [2, 4], 4: [3], 5: [1, 6] }
const tree = {
  nodes: Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 9].map((id) => [
      id,
      {
        id,
        kind: id === 4 || id === 6 ? 'notable' : 'small',
        edges: EDGES[id] ?? [id - 1],
        ...(id === 9 ? { ascendancy: 'Lich' } : {})
      } as unknown as Poe2TreeNode
    ])
  )
} as unknown as Poe2CompactTree

const point = (node: number, from: number, to = 100): Poe2PlannedPoint => ({
  node,
  from,
  to,
  weaponSet: 0,
  ofAscendancy: node === 9,
  links: EDGES[node] ?? [node - 1]
})
const plan: Poe2PlannerPlan = {
  points: [point(9, 1), point(2, 2), point(3, 3), point(4, 3), point(5, 8), point(6, 9)],
  notes: [],
  unknown: { points: 0, gems: 0, items: 0 },
  leftOut: { points: 0, gems: 0, items: 0 },
  apart: 0,
  starts: [1],
  attributesUnsaid: 0,
  classKnown: true,
  ascendancy: 'known'
}
const ask = (has: number[], level: number | null, order: Poe2PlannerPlan | null = plan) =>
  nextPoint({
    tree,
    has: new Set([1, ...has]),
    missing: new Set([2, 3, 4, 5, 6, 9].filter((id) => !has.includes(id))),
    level,
    plan: order
  })

it('goes to the nearest named point when the build says no order', () => {
  expect(ask([], 5, null)).toEqual({ next: { point: 5, to: 6 }, ahead: null })
})

it('follows the order of the build, and never offers a point of the ascendancy', () => {
  expect(ask([], 5)).toEqual({ next: { point: 2, to: 2 }, ahead: { left: 3, nextLevel: 8 } })
  expect(ask([2, 3], 5)).toEqual({ next: { point: 4, to: 4 }, ahead: { left: 1, nextLevel: 8 } })
  expect(ask([2, 3, 4], 5)).toEqual({
    next: { point: 5, to: 5 },
    ahead: { left: 0, nextLevel: 8 }
  })
})

it('only gives a point that can really be taken', () => {
  const ahead = { left: 2, nextLevel: null }
  const late = { ...plan, points: [point(4, 1), point(5, 1)] }
  expect(ask([], 5, late)).toEqual({ next: { point: 5, to: 5 }, ahead })
  // Nothing of the order is beside the person: by the nearest, through what the stage has.
  const far = { ...plan, points: [point(4, 1)] }
  expect(ask([], 5, far)).toEqual({ next: { point: 5, to: 6 }, ahead: null })
})

it('leaves out what the build gives back before this level', () => {
  const back = { ...plan, points: [point(2, 1, 4), point(5, 1)] }
  expect(ask([], 5, back).next).toEqual({ point: 5, to: 5 })
})

it('without a level, or with the order done, goes on by the nearest', () => {
  expect(ask([], null)).toEqual({ next: { point: 5, to: 6 }, ahead: null })
  expect(ask([2, 3, 4], 5, { ...plan, points: [point(2, 1)] })).toEqual({
    next: { point: 5, to: 6 },
    ahead: null
  })
  expect(ask([2, 3, 4, 5, 6], 5)).toEqual({ next: null, ahead: null })
})

// A guide may mark its finished tree from the first level on.
it('counts up to their level only the points a level can have', () => {
  const all = { ...plan, points: [point(2, 1), point(3, 1), point(4, 1), point(5, 1)] }
  expect(ask([2], 2, all).ahead).toEqual({ left: 0, nextLevel: 3 })
  expect(ask([2], 3, all).ahead).toEqual({ left: 1, nextLevel: 4 })
})
