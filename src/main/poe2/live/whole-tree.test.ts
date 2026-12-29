import { expect, it } from 'vitest'
import type { PassivePoints, PassivePoint } from './passive-points'
import { wholeTree } from './whole-tree'

/** 1 is the start; 1-2-3-4-5-6 in a row, and 3-7-6 beside it. */
const NEAR: Readonly<Record<number, readonly number[]>> = {
  1: [2],
  2: [1, 3],
  3: [2, 4, 7],
  4: [3, 5],
  5: [4, 6],
  6: [5, 7],
  7: [3, 6]
}
const points = {
  byId: new Map(
    Object.entries(NEAR).map(([id, near]) => [
      Number(id),
      { id: Number(id), near: new Set(near) } as unknown as PassivePoint
    ])
  )
} as unknown as PassivePoints

it('closes a hole by the shortest way, and adds nothing to a tree without one', () => {
  expect(wholeTree([2, 3, 4], [1], points, 50)).toEqual([])
  expect(wholeTree([4, 5], [1], points, 50)).toEqual([2, 3])
  expect(wholeTree([2, 3, 6], [1], points, 50)).toEqual([7])
})

it('spends no more points than the level gives', () => {
  // Level 1 shows at most 48: those of the campaign, once in each set of weapons.
  const many = Array.from({ length: 48 }, (_, index) => 100 + index)
  const row = new Map(points.byId)
  many.forEach((id, index) =>
    row.set(id, {
      id,
      near: new Set([id - 1, ...(index < 47 ? [id + 1] : [])])
    } as unknown as PassivePoint)
  )
  expect(wholeTree([...many, 4], [1], { ...points, byId: row }, 1)).toEqual([])
})

it('leaves alone the points a jewel holds from afar', () => {
  const jewel = {
    slot: 'Jewel 3',
    text: 'Passives in Radius can be Allocated without being connected to your tree'
  } as const
  expect(wholeTree([5], [1], points, 50, [jewel])).toEqual([])
})
