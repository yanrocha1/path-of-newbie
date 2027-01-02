import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2OptimizedBuild,
  type Poe2OptimizeOptions,
  type Poe2PhaseReading,
  type Poe2PhaseSelection,
  type Poe2PlanStep
} from '../../../shared/poe2/engine'
import type { Poe2TreeVersion } from '../../../shared/poe2/build'
import type { PlanSuggestion } from '../../../shared/poe2/plan'
import type { SwapRefusal } from '../../../shared/poe2/swap'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { mapErrorToReason } from '../engine/pob-engine-guard'
import { isGivingWay, patiently } from '../engine/pob-engine-loan'
import { asList, asRec } from '../engine/pob-engine-upgrade-values'
import { measurePlans, numbersWith, type SendToEngine } from '../engine/pob-engine-readings'
import type { PobEngineService } from '../engine/pob-engine-service'
import { stoppersAmong, type SupportGem } from '../swap/support-gems'
import { steppedXml, type StepTexts } from '../swap/step-xml'
import { watchBuild } from '../swap/swap-watch'
import type { StepReading } from './plan-card'
import type { MeasurePlans } from './plan-order'
import type { PlanNumbers } from './plan-small-steps'

type Reason = { readonly reason: SwapRefusal }

export type WrittenStep = {
  /** The build with the step in it. */
  readonly xml: string
  readonly before: StepReading
  readonly after: StepReading
  /** The one the main skill uses. */
  readonly weaponSet: 1 | 2
  /** How much more each use costs, for the other skills with a new support, by their group. */
  readonly manaCosts: ReadonlyMap<number, number | null>
}

export type NumbersOfPlans = {
  readonly numbers: readonly PlanNumbers[]
  readonly mainGroup: number | null
}

/** What only the app itself says of a search: never the AI. */
export type PlanWanted = PlanSuggestion & Pick<Poe2OptimizeOptions, 'sparePoints' | 'extraSeconds'>

/** All a plan needs from the engine; the tests give a pretend one. */
export type PlanEngine = {
  /** The names of the supports that end freezing, shocking and igniting. */
  readonly stoppers: () => Promise<ReadonlySet<string>>
  /** Null when the app has no tree of that version. */
  readonly tree: (version: Poe2TreeVersion) => Promise<Poe2CompactTree | null>
  readonly search: (
    wanted: PlanWanted,
    signal: AbortSignal
  ) => Promise<Poe2PhaseReading<Poe2OptimizedBuild>>
  readonly split: (
    built: Poe2OptimizedBuild,
    wanted: PlanWanted,
    signal: AbortSignal
  ) => Promise<Poe2PhaseReading<readonly Poe2PlanStep[]>>
  /** Every number of the saved build with each plan; the first is of the build as it is. */
  readonly numbers: (
    savedXml: string,
    phase: Poe2PhaseSelection,
    plans: readonly Poe2BuildPlan[]
  ) => Promise<NumbersOfPlans | Reason>
  /** The same, with what each plan gives over the saved build. */
  readonly gains: (
    savedXml: string,
    phase: Poe2PhaseSelection,
    plans: readonly Poe2BuildPlan[]
  ) => ReturnType<MeasurePlans>
  /** Writes a step in a build and reads both from their texts, from nothing. */
  readonly write: (
    savedXml: string,
    from: string,
    phase: Poe2PhaseSelection,
    changes: Poe2BuildPlan
  ) => Promise<WrittenStep | Reason>
}

type Engine = Parameters<Parameters<typeof patiently>[0]>[0]

const optionsOf = ({ kind: _kind, ...options }: PlanWanted): Poe2OptimizeOptions => options

async function textsOf(
  send: SendToEngine,
  plan: Poe2BuildPlan
): Promise<StepTexts & Pick<WrittenStep, 'weaponSet'>> {
  const { items, weaponSet } = asRec(await send({ op: 'planTexts', params: { plan } }))
  return {
    items: asList(items).flatMap(({ slot, raw }) =>
      typeof slot === 'string' && typeof raw === 'string' ? [{ slot, raw }] : []
    ),
    weaponSet: weaponSet === 2 ? 2 : 1
  }
}

export function planEngine(
  service: Pick<PobEngineService, 'borrowShown' | 'plans' | 'getTreeData'>,
  readGems: () => Promise<readonly SupportGem[]>
): PlanEngine {
  /** Only on the build the plan is for, never on one saved in the meantime. */
  const borrow: <T>(
    savedXml: string,
    task: (engine: Engine) => Promise<T>
  ) => Promise<T | Reason> = (savedXml, task) =>
    service.borrowShown(
      patiently(async (engine, xml) => {
        if (xml !== savedXml) {
          return { reason: 'stale' as const }
        }
        try {
          return await task(engine)
        } catch (error) {
          if (isGivingWay(error)) {
            throw error
          }
          console.error('[poe2] a step of the plan was not worked out', error)
          return { reason: mapErrorToReason(error) }
        }
      })
    )
  /** Loads the build itself: whoever had the engine before may have left another one in it. */
  const numbersIn = async (
    engine: Engine,
    savedXml: string,
    phase: Poe2PhaseSelection,
    plans: readonly Poe2BuildPlan[]
  ): Promise<NumbersOfPlans> => {
    await engine.loadBuild(savedXml)
    const { stats } = (await engine.selectPhase(phase)).data
    const all: PlanNumbers[] = []
    for (const plan of [UNCHANGED_PLAN, ...plans]) {
      all.push(await engine.read(numbersWith(plan)))
    }
    return { numbers: all, mainGroup: stats.phase.mainSocketGroup }
  }
  return {
    stoppers: async () => stoppersAmong(await readGems()),
    tree: (version) => service.getTreeData(version),
    numbers: (savedXml, phase, plans) =>
      borrow(savedXml, (engine) => numbersIn(engine, savedXml, phase, plans)),
    // One loan for both: between two, another build or stage may be loaded.
    gains: async (savedXml, phase, plans) => {
      const measured = await borrow(savedXml, async (engine) => {
        const numbers = await numbersIn(engine, savedXml, phase, plans)
        return { ...numbers, gained: await engine.read((send) => measurePlans(send, plans)) }
      })
      if ('reason' in measured || !measured.gained) {
        return null
      }
      const { gained, ...numbers } = measured
      return { ...numbers, gains: gained.plans.flatMap((one) => one?.gain ?? []) }
    },
    search: (wanted, signal) => service.plans.optimize(optionsOf(wanted), signal),
    split: (built, wanted, signal) => service.plans.planSteps(built, optionsOf(wanted), signal),
    write: async (savedXml, from, phase, changes) => {
      const gems = await readGems()
      return borrow(savedXml, async (engine) => {
        const readText = async (xml: string): Promise<StepReading> => {
          await engine.loadBuild(xml)
          const reading = (await engine.selectPhase(phase)).data
          return { reading, watched: await engine.read(watchBuild) }
        }
        const before = await readText(from)
        const texts = await engine.read((send) => textsOf(send, changes))
        const manaCosts = new Map<number, number | null>()
        const { mainSocketGroup } = before.reading.stats.phase
        for (const group of new Set(changes.supports.map((support) => support.group))) {
          if (group !== mainSocketGroup) {
            const alone = await engine.read((send) => measurePlans(send, [changes], { group }))
            manaCosts.set(group, alone?.plans[0]?.gain.manaCost ?? null)
          }
        }
        const after = await readText(steppedXml(from, changes, texts, gems, null))
        const xml = steppedXml(from, changes, texts, gems, after.reading.stats)
        return { xml, before, after, weaponSet: texts.weaponSet, manaCosts }
      })
    }
  }
}
