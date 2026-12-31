import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2PlanStep,
  type Poe2UpgradeGain
} from '../../../shared/poe2/engine'
import { feelOf, givesLittle } from './plan-feel'
import { walkOf, type PlanTree } from './plan-walk'
import { SMALL_STEP, type PlanNumbers } from './plan-small-steps'

export type OrderedSteps = {
  readonly steps: readonly Poe2PlanStep[]
  /** Of the build as it is and then with each step and those before it. */
  readonly numbers: readonly PlanNumbers[]
}

/** The plans measured on the saved build; null when the engine takes one of them for impossible. */
export type MeasurePlans = (plans: readonly Poe2BuildPlan[]) => Promise<{
  readonly numbers: readonly PlanNumbers[]
  readonly gains: readonly Poe2UpgradeGain[]
} | null>

const together = (one: Poe2BuildPlan, more: Poe2BuildPlan): Poe2BuildPlan => ({
  items: [...one.items, ...more.items],
  runes: [...one.runes, ...more.runes],
  anoint: more.anoint ?? one.anoint,
  supports: [...one.supports, ...more.supports],
  gems: [...one.gems, ...more.gems],
  add: [...one.add, ...more.add],
  remove: [...one.remove, ...more.remove],
  mainOnly: [...one.mainOnly, ...more.mainOnly],
  attributes: [...one.attributes, ...more.attributes]
})

const slotsOf = ({ items, runes, anoint }: Poe2BuildPlan): readonly string[] => [
  ...items.map(({ slot }) => slot),
  ...runes.map(({ slot }) => slot),
  ...(anoint === null ? [] : ['Amulet'])
]

/** Whether nothing after it stands on it: points hold the way of others, and a rune its piece. */
function mayWait({ changes }: Poe2PlanStep, later: readonly Poe2PlanStep[]): boolean {
  const slots = new Set(slotsOf(changes))
  return (
    [changes.add, changes.remove, changes.attributes].every(({ length }) => length === 0) &&
    !later.some((step) => slotsOf(step.changes).some((slot) => slots.has(slot)))
  )
}

/** The same build measured twice may differ by this much. */
const ROUNDING = 0.0005

const falls = (name: string, before: PlanNumbers, after: PlanNumbers): boolean => {
  const was = before[name] ?? 0
  return (after[name] ?? 0) < was - Math.abs(was) * SMALL_STEP
}

/** No step may take damage or effective life it did not take before, whoever stops on the way must
 *  not be left with less than at the start, and the build is never short of an attribute or Spirit. */
function keepsTheSum(old: OrderedSteps, now: OrderedSteps, order: readonly number[]): boolean {
  const today = now.numbers[0] ?? {}
  const lowest = (name: string): number =>
    Math.min(...old.numbers.map((numbers) => numbers[name] ?? 0)) * (1 - ROUNDING)
  return order.every((from, at) => {
    const [before = {}, after = {}] = [now.numbers[at], now.numbers[at + 1]]
    const [wasBefore = {}, wasAfter = {}] = [old.numbers[from], old.numbers[from + 1]]
    return (
      ['damage', 'hits', 'toughness'].every(
        (name) =>
          (after[name] ?? 0) >= lowest(name) &&
          (!falls(name, before, after) || falls(name, wasBefore, wasAfter))
      ) &&
      ['+spirit', '+str', '+dex', '+int'].every(
        (name) => (after[name] ?? 0) >= Math.min(0, today[name] ?? 0) - 0.01
      )
    )
  })
}

/** Moves the steps that `isLate` as near the end as they can go: past the last one first, then before
 *  it, and so on. One stays where it is when the others need it or the sum would not be the same. */
async function lateLast(
  found: OrderedSteps,
  measure: MeasurePlans,
  isLate: readonly boolean[],
  mayMove: (
    step: Poe2PlanStep,
    passed: readonly Poe2PlanStep[],
    all: readonly Poe2PlanStep[]
  ) => boolean
): Promise<OrderedSteps> {
  const { steps } = found
  let best = found
  let order = steps.map((_, at) => at)
  for (const [at, step] of steps.entries()) {
    const start = order.indexOf(at)
    const rest = order.filter((other) => other !== at)
    for (let place = rest.length; isLate[at] && place > start; place -= 1) {
      const passed = rest.slice(start, place)
      if (passed.every((other) => isLate[other])) {
        break
      }
      const next = [...rest.slice(0, place), at, ...rest.slice(place)]
      const now = mayMove(step, stepsAt(passed), stepsAt(next))
        ? await inOrder(stepsAt(next))
        : null
      if (now && keepsTheSum(found, now, next)) {
        best = now
        order = next
        break
      }
    }
  }
  return best

  function stepsAt(places: readonly number[]): readonly Poe2PlanStep[] {
    return places.flatMap((place) => steps[place] ?? [])
  }

  async function inOrder(all: readonly Poe2PlanStep[]): Promise<OrderedSteps | null> {
    let plan = UNCHANGED_PLAN
    const moved = all.map((one) => {
      plan = together(plan, one.changes)
      return { ...one, plan }
    })
    const measured = await measure(moved.map((one) => one.plan))
    if (!measured || measured.gains.length !== moved.length) {
      return null
    }
    return {
      steps: moved.map((one, at) => ({ ...one, gain: measured.gains[at] ?? one.gain })),
      numbers: measured.numbers
    }
  }
}

/** A step that changes how the build plays and gives little goes as near the end as it can, so
 *  the person may stop before it. */
export function littleFeelLast(
  found: OrderedSteps,
  mainGroup: number | null,
  measure: MeasurePlans,
  stoppers: ReadonlySet<string> = new Set()
): Promise<OrderedSteps> {
  const { steps, numbers } = found
  const isLittle = steps.map((step, at) => {
    const [before = {}, after = {}] = [numbers[at], numbers[at + 1]]
    const gainBefore = steps[at - 1]?.gain ?? null
    return (
      givesLittle(before, after) &&
      feelOf(step, { gainBefore, before, after, mainGroup, stoppers }).size > 0
    )
  })
  return lateLast(found, measure, isLittle, mayWait)
}

const costsGold = ({ changes }: Poe2PlanStep): boolean => changes.remove.length > 0

/** Giving a point back costs gold, so the steps that only use what the person has come before. */
export function goldLast(
  found: OrderedSteps,
  tree: PlanTree,
  measure: MeasurePlans
): Promise<OrderedSteps> {
  const most = Math.max(0, ...(walkOf(found.steps, tree)?.spent ?? []))
  const loose = new Set(walkOf(found.steps, tree)?.loose)
  return lateLast(found, measure, found.steps.map(costsGold), (step, passed, all) => {
    const slots = new Set(slotsOf(step.changes))
    const walk = walkOf(all, tree)
    return (
      !passed.some(({ changes }) => slotsOf(changes).some((slot) => slots.has(slot))) &&
      walk !== null &&
      walk.spent.every((spent) => spent <= most) &&
      walk.loose.every((id) => loose.has(id))
    )
  })
}
