import { describe, expect, it } from 'vitest'
import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2PlanStep,
  type Poe2UpgradeGain
} from '../../../shared/poe2/engine'
import { planLeft } from '../../../shared/poe2/upgrades'
import { littleFeelLast, type MeasurePlans, type OrderedSteps } from './plan-order'
import type { PlanNumbers } from './plan-small-steps'

/** What each change of the pretend build gives, as a part of its damage and speed. */
type Part = {
  readonly name: string
  readonly damage: number
  readonly speed?: number
  readonly change: Partial<Poe2BuildPlan>
}
const support = (group: number, index: number): Partial<Poe2BuildPlan> => ({
  supports: [{ group, index, gemId: `gem-${group}-${index}` }]
})
const SLOW: Part = { name: 'slow', damage: 0.02, speed: -0.1, change: support(1, 2) }
const POINT: Part = { name: 'point', damage: 0.03, change: { add: [7] } }
const OTHER: Part = { name: 'other', damage: 0.04, change: support(2, 2) }

const isIn = (whole: Poe2BuildPlan, { change }: Part): boolean =>
  JSON.stringify(planLeft({ ...UNCHANGED_PLAN, ...change }, whole)) ===
  JSON.stringify(UNCHANGED_PLAN)

function pretend(
  parts: readonly Part[],
  twist: (whole: Poe2BuildPlan, numbers: PlanNumbers) => PlanNumbers = (_whole, numbers) => numbers
) {
  const total = (plan: Poe2BuildPlan, of: 'damage' | 'speed'): number =>
    parts.reduce((all, part) => (isIn(plan, part) ? all * (1 + (part[of] ?? 0)) : all), 1)
  const numbersOf = (plan: Poe2BuildPlan): PlanNumbers =>
    twist(plan, { damage: 1000 * total(plan, 'damage'), hits: 0, toughness: 500, '+str': 5 })
  const gainOf = (plan: Poe2BuildPlan) =>
    ({ damage: total(plan, 'damage') - 1, speed: total(plan, 'speed') - 1, area: 0 }) as unknown
  const measured: (readonly Poe2BuildPlan[])[] = []
  const measure: MeasurePlans = async (plans) => {
    measured.push(plans)
    return {
      numbers: [UNCHANGED_PLAN, ...plans].map(numbersOf),
      gains: plans.map((plan) => gainOf(plan) as Poe2UpgradeGain)
    }
  }
  let plan = UNCHANGED_PLAN
  const steps = parts.map(({ name, change }) => {
    const changes = { ...UNCHANGED_PLAN, ...change }
    plan = {
      ...plan,
      items: [...plan.items, ...changes.items],
      runes: [...plan.runes, ...changes.runes],
      supports: [...plan.supports, ...changes.supports],
      add: [...plan.add, ...changes.add],
      remove: [...plan.remove, ...changes.remove]
    }
    return {
      plan,
      changes,
      gain: gainOf(plan),
      supports: changes.supports.map(({ group }) => ({ group, in: name })),
      pieces: changes.items.map(({ slot }) => ({ slot, lostSkills: [name], newSkills: [] }))
    } as unknown as Poe2PlanStep
  })
  const numbers = [UNCHANGED_PLAN, ...steps.map((step) => step.plan)].map(numbersOf)
  return { found: { steps, numbers }, measure, measured }
}
const order = (now: OrderedSteps, parts: readonly Part[]): readonly (string | undefined)[] =>
  now.steps.map(
    ({ changes }) => parts.find(({ change }) => isIn(changes, { ...SLOW, change }))?.name
  )

describe('a step that plays differently and gives little', () => {
  it('goes to the end, and every step is measured again there', async () => {
    const parts = [SLOW, POINT, OTHER]
    const { found, measure, measured } = pretend(parts)
    const now = await littleFeelLast(found, 1, measure)
    expect(order(now, parts)).toEqual(['point', 'other', 'slow'])
    expect(measured).toHaveLength(1)
    expect(now.numbers.map(({ damage }) => Math.round(damage ?? 0))).toEqual([
      1000, 1030, 1071, 1093
    ])
    expect(now.steps.map(({ gain }) => gain.speed)).toEqual([0, 0, expect.closeTo(-0.1)])
    expect(now.steps.at(-1)?.plan).toEqual({
      ...found.steps.at(-1)?.plan,
      supports: [...(OTHER.change.supports ?? []), ...(SLOW.change.supports ?? [])]
    })
  })

  it('goes before a step that gives damage back, so no stop is below the start', async () => {
    const back: Part = { name: 'back', damage: -0.04, change: { remove: [9] } }
    const parts = [SLOW, POINT, back]
    const { found, measure } = pretend(parts)
    const now = await littleFeelLast(found, 1, measure)
    expect(order(now, parts)).toEqual(['point', 'slow', 'back'])
    expect(now.numbers.every(({ damage }) => (damage ?? 0) >= 1000)).toBe(true)
  })

  it('stays when it gives a lot, is not of the main skill, or is already last', async () => {
    const big = pretend([{ ...SLOW, damage: 0.06 }, POINT])
    expect(await littleFeelLast(big.found, 1, big.measure)).toBe(big.found)
    const small = pretend([SLOW, POINT])
    expect(await littleFeelLast(small.found, 3, small.measure)).toBe(small.found)
    const last = pretend([POINT, SLOW])
    expect(await littleFeelLast(last.found, 1, last.measure)).toBe(last.found)
    expect([...big.measured, ...small.measured, ...last.measured]).toEqual([])
  })

  it('goes to the end too when it stops freezing, of whatever skill, by its support alone', async () => {
    const parts = [OTHER, POINT]
    const { found, measure } = pretend(parts)
    expect(order(await littleFeelLast(found, 1, measure, new Set(['other'])), parts)).toEqual([
      'point',
      'other'
    ])
    const swap = found.steps.map((step) => ({
      ...step,
      supports: step.supports.map((one) => ({ ...one, out: 'one more' }))
    }))
    const same = { ...found, steps: swap }
    // The skill had stopped freezing before it.
    expect(await littleFeelLast(same, 1, measure, new Set(['other', 'one more']))).toBe(same)
  })

  it('stays when another step stands on it', async () => {
    const points = pretend([{ ...SLOW, change: { ...SLOW.change, add: [3] } }, POINT])
    expect(await littleFeelLast(points.found, 1, points.measure)).toBe(points.found)
    const piece = { slot: 'Helmet', raw: 'x' }
    const rune = { slot: 'Helmet', index: 1, name: 'Rune' } as never
    const runes = pretend([
      { name: 'helmet', damage: 0.01, change: { items: [piece] } },
      { name: 'rune', damage: 0.03, change: { runes: [rune] } }
    ])
    expect(await littleFeelLast(runes.found, 1, runes.measure)).toBe(runes.found)
  })

  it('stays when the new order costs damage, an attribute, or is refused by the engine', async () => {
    const without = (whole: Poe2BuildPlan): boolean => !isIn(whole, SLOW) && isIn(whole, POINT)
    const worse = pretend([SLOW, POINT], (whole, numbers) =>
      without(whole) ? { ...numbers, damage: 900 } : numbers
    )
    expect(await littleFeelLast(worse.found, 1, worse.measure)).toBe(worse.found)
    const weak = pretend([SLOW, POINT], (whole, numbers) =>
      without(whole) ? { ...numbers, '+str': -3 } : numbers
    )
    expect(await littleFeelLast(weak.found, 1, weak.measure)).toBe(weak.found)
    const { found } = pretend([SLOW, POINT])
    expect(await littleFeelLast(found, 1, async () => null)).toBe(found)
  })
})
