import type { Poe2PhaseSelection } from '../../../shared/poe2/engine'
import {
  isOutOfMemory,
  PobEngineWorkerSession,
  type PobEngineCallResult,
  type Poe2EngineRequestBody
} from './pob-engine-worker-session'

type SwapOp = 'swapItem' | 'swapItems' | 'fitAttributes' | 'swapNode' | 'swapSupport'
type SwapRequest = Extract<Poe2EngineRequestBody, { op: SwapOp }>
type Held = {
  readonly xml: string | null
  readonly phases: readonly Poe2PhaseSelection[]
  readonly swaps: readonly SwapRequest[]
}

/** A build that does not fit takes all the memory allowed, for seconds, to find that out. */
const REFUSED_FOR_MS = 10 * 60_000

/**
 * A worker session that knows what its process holds (the build, its stage and the swaps not undone
 * yet), so that a new process can take over exactly where the old one was.
 */
export class PobEngineBuildSession extends PobEngineWorkerSession {
  private xml: string | null = null
  private phases: readonly Poe2PhaseSelection[] = []
  private swaps: readonly SwapRequest[] = []
  /** The build put aside, while its process lives. */
  private aside: Held | null = null
  private loads = 0
  private refused: {
    readonly xml: string
    readonly until: number
    readonly error: unknown
  } | null = null

  constructor(options: ConstructorParameters<typeof PobEngineWorkerSession>[0]) {
    super({
      ...options,
      onStarted: () => {
        this.holdOnly(null)
        this.aside = null
        this.loads = 0
        options.onStarted()
      }
    })
  }

  override async send<T>(
    body: Poe2EngineRequestBody,
    timeoutMs?: number
  ): Promise<PobEngineCallResult<T>> {
    const { refused } = this
    if (body.op === 'load' && refused?.xml === body.xml && Date.now() < refused.until) {
      throw refused.error
    }
    try {
      const result = await super.send<T>(body, timeoutMs)
      this.remember(body)
      return result
    } catch (error) {
      // These can stop half way, where nobody knows what is open. A failed swap leaves nothing behind.
      if (
        body.op === 'load' ||
        body.op === 'selectPhase' ||
        body.op === 'undo' ||
        body.op === 'takeBack'
      ) {
        this.holdOnly(null)
      }
      if (body.op === 'load' && error instanceof Error && isOutOfMemory(error.message)) {
        // What was open before took part of the memory: alone in a process it may fit.
        if (this.loads > 0) {
          return this.send<T>(body, timeoutMs)
        }
        this.refused = { xml: body.xml, until: Date.now() + REFUSED_FOR_MS, error }
      }
      throw error
    }
  }

  /** How much text there is in the build that is open. */
  get size(): number {
    return this.xml?.length ?? 0
  }

  hasAside(): boolean {
    return this.isRunning() && this.aside !== null
  }

  /** False when there is no known build to carry over, and then nothing was restarted. */
  async restartKeepingBuild(): Promise<boolean> {
    if (!this.isRunning() || this.xml === null) {
      return false
    }
    const steps: readonly Poe2EngineRequestBody[] = [
      { op: 'load', xml: this.xml, cleanAfter: true },
      ...this.phases.map((params) => ({ op: 'selectPhase', params }) as const),
      ...this.swaps
    ]
    await this.stopCleanly()
    try {
      for (const step of steps) {
        await this.send(step)
      }
      return true
    } catch (error) {
      // Half a build must not pass for the whole one: with no process, the next request loads it again.
      await this.stopCleanly()
      throw error
    }
  }

  private remember(request: Poe2EngineRequestBody): void {
    if (request.op === 'load') {
      this.holdOnly(request.xml)
      this.loads += 1
      this.refused = null
    } else if (request.op === 'selectPhase') {
      const phase = request.params
      this.phases = choosesEverything(phase) ? [phase] : [...this.phases, phase]
      // The engine drops every open swap when a stage is chosen.
      this.swaps = []
    } else if (
      request.op === 'swapItem' ||
      request.op === 'swapItems' ||
      request.op === 'fitAttributes' ||
      request.op === 'swapNode' ||
      request.op === 'swapSupport'
    ) {
      this.swaps = [...this.swaps, request]
    } else if (request.op === 'undo') {
      const last = this.swaps.findLastIndex(({ op }) => op !== 'fitAttributes')
      this.swaps = this.swaps.filter((_, at) => at !== last)
    } else if (request.op === 'putAside') {
      this.aside = { xml: this.xml, phases: this.phases, swaps: this.swaps }
    } else if (request.op === 'takeBack' && this.aside) {
      ;({ xml: this.xml, phases: this.phases, swaps: this.swaps } = this.aside)
      this.aside = null
    }
  }

  private holdOnly(xml: string | null): void {
    this.xml = xml
    this.phases = []
    this.swaps = []
  }
}

/** A stage that leaves something out keeps it from the one before, so that one still matters.
 *  The weapon set is never kept: left out, the engine takes the one saved in the build. */
function choosesEverything(phase: Poe2PhaseSelection): boolean {
  return [
    phase.spec,
    phase.itemSet,
    phase.skillSet,
    phase.configSet,
    phase.level,
    phase.mainSocketGroup
  ].every((choice) => choice !== undefined)
}
