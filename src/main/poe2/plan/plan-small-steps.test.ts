import { describe, expect, it } from 'vitest'
import { UNCHANGED_PLAN, type Poe2PlanStep } from '../../../shared/poe2/engine'
import { withoutSmallSteps, type PlanNumbers } from './plan-small-steps'

/** A step that takes one more point, on top of the ones before it. */
const steps = (count: number): Poe2PlanStep[] =>
  Array.from({ length: count }, (_, at) => ({
    plan: { ...UNCHANGED_PLAN, add: Array.from({ length: at + 1 }, (_node, id) => id + 1) },
    gain: {},
    pieces: [],
    runes: [],
    anoint: null,
    supports: [],
    nodesIn: [{ id: at + 1 }],
    nodesOut: [],
    nodesChanged: []
  })) as unknown as Poe2PlanStep[]
const damage = (...all: number[]): PlanNumbers[] => all.map((value) => ({ damage: value }))
const added = (kept: ReturnType<typeof withoutSmallSteps>): unknown[] =>
  kept.steps.map(({ changes }) => changes.add)

describe('a step too small to notice', () => {
  it('goes with the next one', () => {
    const kept = withoutSmallSteps(steps(3), damage(1000, 1005, 1030, 1100))
    expect(added(kept)).toEqual([[1, 2], [3]])
    expect(kept.steps[0]?.nodesIn).toHaveLength(2)
    expect(kept.hidden).toBe(0)
  })

  it('is hidden at the end, and counted', () => {
    const kept = withoutSmallSteps(steps(3), damage(1000, 1100, 1101, 1102))
    expect(added(kept)).toEqual([[1]])
    expect(kept.hidden).toBe(2)
  })

  it('gets its card when it mends a resistance that is short', () => {
    const cold = (value: number): PlanNumbers => ({ damage: 1000, '=ColdResist': value })
    expect(withoutSmallSteps(steps(1), [cold(60), cold(64)]).steps).toHaveLength(1)
    expect(withoutSmallSteps(steps(1), [cold(75), cold(79)]).hidden).toBe(1)
  })
})
