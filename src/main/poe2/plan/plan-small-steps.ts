import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2PlanStep,
  type Poe2UpgradeGain
} from '../../../shared/poe2/engine'
import { planLeft } from '../../../shared/poe2/upgrades'

/** Every number the engine watches, by its own name. */
export type PlanNumbers = Readonly<Record<string, number>>

type Named = Pick<
  Poe2PlanStep,
  'pieces' | 'runes' | 'supports' | 'nodesIn' | 'nodesOut' | 'nodesChanged' | 'anoint'
>

/** One step as the person takes it. */
export type PlannedStep = Named & {
  /** Everything that differs from the build of the file, with this step and those before it. */
  readonly plan: Poe2BuildPlan
  readonly changes: Poe2BuildPlan
  /** Against the file. */
  readonly gain: Poe2UpgradeGain
  readonly numbers: PlanNumbers
}

/** What the person would hardly notice. */
export const SMALL_STEP = 0.01
/** Where the game stops an elemental resistance, unless an item says otherwise. */
const RESISTANCE_LIMIT = 75
const RESISTANCES = ['=FireResist', '=ColdResist', '=LightningResist']

const grows = (before: PlanNumbers, after: PlanNumbers, name: string): boolean => {
  const [was = 0, is = 0] = [before[name], after[name]]
  return is > was * (1 + SMALL_STEP) && is > was
}

/** An elemental resistance that was short goes up. */
export const mends = (before: PlanNumbers, after: PlanNumbers): boolean =>
  RESISTANCES.some((name) => {
    const was = before[name] ?? 0
    return was < RESISTANCE_LIMIT && (after[name] ?? 0) >= was + 1
  })

/** Whether a step is worth a card of its own: something the person feels, or something mended. */
export function isWorthAStep(before: PlanNumbers, after: PlanNumbers): boolean {
  return (
    ['damage', 'hits', 'toughness'].some((name) => grows(before, after, name)) ||
    mends(before, after)
  )
}

function together(
  steps: readonly Poe2PlanStep[],
  from: Poe2BuildPlan
): Omit<PlannedStep, 'numbers'> {
  const last = steps.at(-1)!
  return {
    plan: last.plan,
    changes: planLeft(last.plan, from),
    gain: last.gain,
    pieces: steps.flatMap(({ pieces }) => pieces),
    runes: steps.flatMap(({ runes }) => runes),
    anoint: steps.find(({ anoint }) => anoint)?.anoint ?? null,
    supports: steps.flatMap(({ supports }) => supports),
    nodesIn: steps.flatMap(({ nodesIn }) => nodesIn),
    nodesOut: steps.flatMap(({ nodesOut }) => nodesOut),
    nodesChanged: steps.flatMap(({ nodesChanged }) => nodesChanged)
  }
}

/** A step too small to notice goes with the next one. Those left at the end are hidden, and counted.
 *  `numbers` are of the build with each step and, before them, of the file. */
export function withoutSmallSteps(
  steps: readonly Poe2PlanStep[],
  [today, ...numbers]: readonly PlanNumbers[]
): { readonly steps: readonly PlannedStep[]; readonly hidden: number } {
  const kept: PlannedStep[] = []
  let small: Poe2PlanStep[] = []
  steps.forEach((step, at) => {
    small = [...small, step]
    const before = kept.at(-1)?.numbers ?? today ?? {}
    const now = numbers[at] ?? {}
    if (isWorthAStep(before, now)) {
      const from = kept.at(-1)?.plan ?? UNCHANGED_PLAN
      kept.push({ ...together(small, from), numbers: now })
      small = []
    }
  })
  return { steps: kept, hidden: small.length }
}
