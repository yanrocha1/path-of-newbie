import type { Poe2Build } from '../../../shared/poe2/build'
import { treeIn } from '../../../shared/poe2/build/build-view'
import {
  UNCHANGED_PLAN,
  type Poe2PhaseReading,
  type Poe2PhaseSelection,
  type Poe2PlanGem,
  type Poe2PlanStep
} from '../../../shared/poe2/engine'
import type { PlanStage, PlanStop } from '../../../shared/poe2/plan'
import type { SwapRefusal } from '../../../shared/poe2/swap'
import { parsePob2Xml } from '../build/pob-parser'
import { stepCard } from './plan-card'
import type { PlanEngine, PlanWanted } from './plan-engine'
import { goldLast, littleFeelLast, type MeasurePlans, type OrderedSteps } from './plan-order'
import type { KeptPlan, KeptStep } from './plan-shelf'
import { withoutSmallSteps, type PlanNumbers } from './plan-small-steps'
import { stepsWithin } from './plan-walk'

/** The end of a search that gives no plan. */
export class PlanStopped extends Error {
  constructor(readonly reason: PlanStop) {
    super(reason)
  }
}

const STOPS: Partial<Record<SwapRefusal, PlanStop>> = {
  stale: 'build-changed',
  'no-build': 'no-build',
  'low-memory': 'low-memory',
  'engine-disabled': 'engine-disabled',
  timeout: 'timeout'
}

/** The text read from nothing adds the same things in another order, and rounds the items' lines. */
const SLACK = 0.002

/** The names of the numbers that are not what the search measured. */
export function differing(expected: PlanNumbers, read: PlanNumbers): readonly string[] {
  return [...new Set([...Object.keys(expected), ...Object.keys(read)])].filter((name) => {
    const [one = 0, other = 0] = [expected[name], read[name]]
    return Math.abs(one - other) > Math.max(0.5, Math.abs(one) * SLACK)
  })
}

/** Searches, splits in steps, and reads each step from the text it leaves. Only what was read again
 *  the same way becomes a card; the first step that differs ends the plan before it. */
export async function makePlan(
  engine: PlanEngine,
  { xml, build }: { readonly xml: string; readonly build: Poe2Build },
  phase: Poe2PhaseSelection,
  wanted: PlanWanted,
  {
    signal,
    onStage,
    gems = [],
    ownFirst = false,
    held
  }: {
    signal: AbortSignal
    onStage: (stage: PlanStage) => void
    /** To raise before anything else, all in one step: it costs next to nothing. */
    gems?: readonly Poe2PlanGem[]
    /** What only uses the points the person has comes before what gives some back, for gold. */
    ownFirst?: boolean
    /** The points the person has, when the tree of the build may be ahead of theirs. */
    held?: readonly number[]
  }
): Promise<Pick<KeptPlan, 'steps' | 'hidden'>> {
  const valuesOf = <T>(reading: Poe2PhaseReading<T>): T => {
    if (reading.status !== 'calculated') {
      throw new PlanStopped(reading.reason)
    }
    return reading.values
  }
  const known = <T extends object>(answer: T | { readonly reason: SwapRefusal }): T => {
    if (signal.aborted) {
      throw new PlanStopped('cancelled')
    }
    if ('reason' in answer) {
      throw new PlanStopped(STOPS[answer.reason] ?? 'engine-error')
    }
    return answer
  }

  const built = valuesOf(await engine.search(wanted, signal))
  onStage('splitting')
  const measured = await withGems(valuesOf(await engine.split(built, wanted, signal)))
  if (measured.length === 0) {
    throw new PlanStopped('nothing-better')
  }
  onStage('checking')
  const { numbers, mainGroup } = known(
    await engine.numbers(
      xml,
      phase,
      measured.map(({ plan }) => plan)
    )
  )
  const found = { steps: measured, numbers }
  const stoppers = await engine.stoppers()
  const measure: MeasurePlans = async (plans) =>
    signal.aborted ? null : engine.gains(xml, phase, plans)
  const felt = await littleFeelLast(found, mainGroup, measure, stoppers)
  const spec = treeIn(build, build.sets.activeTreeIndex)
  const tree = (ownFirst || held) && spec ? await engine.tree(spec.treeVersion) : null
  const ordered =
    ownFirst && tree && spec
      ? await goldLast(felt, { nodes: tree.nodes, taken: spec.nodes }, measure)
      : felt
  let made = await write(ordered)
  // An order of our own that does not read the same is given up; the engine's own is cut there.
  for (const other of new Set([felt, found])) {
    if (other !== ordered && made.kept.length < made.steps) {
      made = await write(other)
    }
  }
  const { kept, hidden } = made
  if (kept.length === 0) {
    throw new PlanStopped('numbers-differ')
  }
  return { steps: kept, hidden }

  /** The search knows nothing of these gems, so every step after them is measured again. */
  async function withGems(steps: readonly Poe2PlanStep[]): Promise<readonly Poe2PlanStep[]> {
    const plans = [UNCHANGED_PLAN, ...steps.map(({ plan }) => plan)]
    const raised = plans.map((plan) => ({ ...plan, gems: [...gems, ...plan.gems] }))
    const again = gems.length > 0 ? await engine.gains(xml, phase, raised) : null
    if (!again || again.gains.length !== raised.length) {
      return steps
    }
    const none = { worse: [], lacks: null }
    const [gain, ...gains] = again.gains
    return [
      {
        plan: raised[0]!,
        changes: { ...UNCHANGED_PLAN, gems },
        gain: gain!,
        ...none,
        since: { gain: gain!, ...none },
        pieces: [],
        runes: [],
        anoint: null,
        supports: [],
        nodesIn: [],
        nodesOut: [],
        nodesChanged: []
      },
      ...steps.map((step, at) => ({ ...step, plan: raised[at + 1]!, gain: gains[at] ?? step.gain }))
    ]
  }

  async function write({ steps: all, numbers: read }: OrderedSteps): Promise<{
    readonly kept: readonly KeptStep[]
    readonly steps: number
    readonly hidden: number
  }> {
    const within = held ? stepsWithin(all, { nodes: tree?.nodes ?? {}, taken: held }) : all.length
    const { steps, hidden } = withoutSmallSteps(all.slice(0, within), read.slice(0, within + 1))
    if (steps.length === 0) {
      throw new PlanStopped('nothing-better')
    }
    const kept: KeptStep[] = []
    let from = { xml, build }
    for (const [at, step] of steps.entries()) {
      const written = known(await engine.write(xml, from.xml, phase, step.changes))
      const different = differing(step.numbers, written.after.watched.now)
      if (different.length > 0) {
        console.error(`[poe2] step ${at + 1} of the plan read differently: ${different.join(', ')}`)
        break
      }
      const next = parsePob2Xml(written.xml, build.source)
      const card = stepCard(step, {
        ...from,
        next,
        before: written.before,
        after: written.after,
        weaponSet: written.weaponSet,
        manaCosts: written.manaCosts,
        gainBefore: steps[at - 1]?.gain ?? null,
        measured: built.measured,
        stoppers
      })
      kept.push({ card, xml: written.xml, reading: written.after.reading })
      from = { xml: written.xml, build: next }
    }
    return { kept, steps: steps.length, hidden }
  }
}
