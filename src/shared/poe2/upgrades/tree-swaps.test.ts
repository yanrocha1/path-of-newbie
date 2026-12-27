import { describe, expect, it } from 'vitest'
import type { Poe2TreeModel } from '../engine/build-plan'
import type { TreePlan } from './tree-state'
import { treesNear } from './tree-swaps'

const node = (id: number, taken: boolean, links: readonly number[]) => ({
  id,
  name: String(id),
  kind: id === 1 ? 'classstart' : 'normal',
  taken,
  set: 'both' as const,
  loose: false,
  free: id !== 1,
  attribute: null,
  options: null,
  links,
  effect: id - 1
})
/** The start holds 2 and 3, and 4 and 5 are free to take. Nobody sees what 2 and 4 do. */
const model = (removed: number): Poe2TreeModel => ({
  nodes: [
    node(1, true, [2, 3, 4, 5]),
    node(2, true, [1]),
    node(3, true, [1]),
    node(4, false, [1]),
    node(5, false, [1])
  ],
  effects: [
    { delta: {}, hidden: false },
    { delta: {}, hidden: true },
    { delta: { hits: removed === 3 ? 10 : -10 }, hidden: false },
    { delta: {}, hidden: true },
    { delta: { hits: 5 }, hidden: false }
  ],
  before: { hits: 100, damage: 100, toughness: 100 },
  floors: {},
  minion: true,
  mostSetPoints: 24
})
const plan: TreePlan = { add: [4], remove: [3], attributes: [], mainOnly: [] }
const near = (branches: 1 | 2): readonly TreePlan[] => {
  const options = { goal: 'damage', sparePoints: 0, branches, most: 20 } as const
  const search = treesNear(model(3), plan, options)
  let step = search.next()
  while (!step.done) {
    step = search.next()
  }
  return step.value
}

describe('treesNear', () => {
  it('gives back what the plan took once it does nothing, never what the person took', () => {
    const [best, ...others] = near(1)
    expect(best).toEqual({ ...plan, add: [], remove: [] })
    expect([best, ...others].some(({ remove }) => remove.includes(2))).toBe(false)
  })
})
