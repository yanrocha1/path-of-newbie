import { expect, it } from 'vitest'
import type { LevelingPlan } from '../../../../shared/poe2/leveling'
import { hasPointToSpend, stepWithoutPoint } from './step-in-playing'

const plan = (points: number, level: number | null = 20) => ({ level, earned: { has: { points } } })
const spent = (count: number) => ({ count })

it('speaks of a point while the level or a bonus gave one that is not in the tree', () => {
  expect(hasPointToSpend({ level: 20, tree: spent(18) }, plan(0))).toBe(true)
  expect(hasPointToSpend({ level: 20, tree: spent(19) }, plan(0))).toBe(false)
  expect(hasPointToSpend({ level: 20, tree: spent(19) }, plan(2))).toBe(true)
  // The app still asks whose build this is: the plan is of nobody and its next step of the first act.
  expect(hasPointToSpend({ level: 60, tree: spent(79) }, plan(0, null))).toBe(true)
  // Nobody said the level: the screen stays with the tree.
  expect(hasPointToSpend({ level: null, tree: spent(90) }, plan(0))).toBe(true)
})

it('never asks for points of somebody who has none to spend', () => {
  const points = { id: 'points/a', kind: 'points', act: 1, state: 'now', take: 17, back: 0 }
  const flask = { id: 'flask/a', kind: 'flask', act: 1, state: 'later' }
  const later = { id: 'gem/a', kind: 'gem', act: 2, state: 'later' }
  const planOf = (...steps: readonly object[]) =>
    ({
      now: 1,
      next: 'points/a',
      left: [],
      acts: [
        { id: 1, steps },
        { id: 2, steps: [later] }
      ]
    }) as unknown as LevelingPlan
  expect(stepWithoutPoint(planOf(points, flask))?.id).toBe('flask/a')
  expect(stepWithoutPoint(planOf(points, { ...flask, state: 'done' }))?.id).toBe('gem/a')
  // At the change of the tree they are given back first.
  expect(stepWithoutPoint(planOf({ ...points, back: 56 }, flask))?.id).toBe('points/a')
})
