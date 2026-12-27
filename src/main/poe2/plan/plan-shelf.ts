import { open, rm } from 'node:fs/promises'
import path from 'node:path'
import type { Poe2EnginePhaseSnapshot } from '../../../shared/poe2/engine'
import type { PlanStop } from '../../../shared/poe2/plan'
import type { SwapCard } from '../../../shared/poe2/swap'
import { putInPlace, readText } from '../saved-data/held-files'

export const POE2_PLANS_FILE = 'poe2-build-plans.json'
/** Of the plans with steps, and of the searches that gave none: these never take the place of those. */
const MOST_KEPT = 3

export type KeptStep = {
  readonly card: SwapCard
  /** The build with this step and those before it, already read from its text once. */
  readonly xml: string
  readonly reading: Poe2EnginePhaseSnapshot
}

export type KeptPlan = {
  readonly id: string
  /** Null while it is being worked out: found like this later, the app closed in the middle. */
  readonly stopped: PlanStop | null
  /** The fingerprint of the build it is for. */
  readonly base: string
  /** Empty without a plan. */
  readonly steps: readonly KeptStep[]
  readonly hidden: number
}

/** A plan with a step in the build of now always stays: it is the only way to give that step back. */
function worthKeeping(
  plans: readonly KeptPlan[],
  inUse: (id: string) => boolean
): readonly KeptPlan[] {
  const others = plans.filter(({ id }) => !inUse(id))
  const latest = (withSteps: boolean): readonly KeptPlan[] =>
    others.filter(({ steps }) => steps.length > 0 === withSteps).slice(0, MOST_KEPT)
  const kept = new Set([...latest(true), ...latest(false)])
  return plans.filter((plan) => inUse(plan.id) || kept.has(plan))
}

const isStep = (value: unknown): boolean => {
  const step: Partial<Record<keyof KeptStep, unknown>> =
    value && typeof value === 'object' ? value : {}
  return typeof step.xml === 'string' && Boolean(step.card) && Boolean(step.reading)
}

function isKept(value: unknown): value is KeptPlan {
  const plan: Partial<Record<keyof KeptPlan, unknown>> =
    value && typeof value === 'object' ? value : {}
  return (
    typeof plan.id === 'string' &&
    typeof plan.base === 'string' &&
    typeof plan.hidden === 'number' &&
    (plan.stopped === null || typeof plan.stopped === 'string') &&
    Array.isArray(plan.steps) &&
    plan.steps.every(isStep)
  )
}

/** The latest plans, in the app's own data. Which steps were taken is not here: the build itself and
 *  its history say that, so a stop at any moment neither loses nor repeats one. */
export class PlanShelf {
  private readonly filePath: string
  private plans: Promise<readonly KeptPlan[]> | null = null
  private lastTurn: Promise<unknown>

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, POE2_PLANS_FILE)
    // A stop while saving leaves whole builds there, which neither removing the build nor forgetting
    // the person would find.
    this.lastTurn = this.dropDraft().catch((error: unknown) => {
      console.error('[poe2] a half-saved plan was not removed', error)
    })
  }

  /** Newest first. */
  async all(): Promise<readonly KeptPlan[]> {
    await this.lastTurn
    return this.load()
  }

  async find(id: string): Promise<KeptPlan | null> {
    return (await this.all()).find((plan) => plan.id === id) ?? null
  }

  /** `readInUse` says which plans have a step in the build of now. */
  keep(plan: KeptPlan, readInUse: () => Promise<(id: string) => boolean>): Promise<void> {
    return this.inTurn(async () => {
      const inUse = await readInUse()
      const others = (await this.load()).filter(({ id }) => id !== plan.id)
      const plans = worthKeeping([plan, ...others], inUse)
      // In memory first: a full disk costs the plan only when the app closes.
      this.plans = Promise.resolve(plans)
      const temporary = `${this.filePath}.tmp`
      try {
        const file = await open(temporary, 'w')
        try {
          await file.writeFile(JSON.stringify(plans), 'utf8')
          await file.sync()
        } finally {
          await file.close()
        }
        await putInPlace(temporary, this.filePath)
      } catch (error) {
        await this.dropDraft().catch(() => undefined)
        throw error
      }
    })
  }

  clear(): Promise<void> {
    return this.inTurn(async () => {
      this.plans = Promise.resolve([])
      await rm(this.filePath, { force: true })
      await this.dropDraft()
    })
  }

  private dropDraft(): Promise<void> {
    return rm(`${this.filePath}.tmp`, { force: true })
  }

  private load(): Promise<readonly KeptPlan[]> {
    this.plans ??= this.read()
    return this.plans
  }

  private async read(): Promise<readonly KeptPlan[]> {
    try {
      const saved: unknown = JSON.parse(await readText(this.filePath))
      return Array.isArray(saved) ? saved.filter(isKept) : []
    } catch {
      return []
    }
  }

  private inTurn(task: () => Promise<void>): Promise<void> {
    const turn = this.lastTurn.then(task, task)
    this.lastTurn = turn.catch(() => undefined)
    return turn
  }
}
