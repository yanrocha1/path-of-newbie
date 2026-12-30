import {
  Poe2EngineError,
  type Poe2AttributeFit,
  type Poe2CalculatedStats,
  type Poe2EngineInfo,
  type Poe2EngineMemorySnapshot,
  type Poe2EnginePhaseSnapshot,
  type Poe2ItemSwapParams,
  type Poe2LeafNodeCandidate,
  type Poe2NodeSwapParams,
  type Poe2PhaseSelection,
  type Poe2PiecesToWear,
  type Poe2SupportSwapParams
} from '../../../shared/poe2/engine'
import {
  spawnNodeForkEngineProcess,
  type PobEngineSpawnConfig,
  type SpawnPobEngineProcess
} from './pob-engine-process'
import { PobEngineBuildSession } from './pob-engine-build-session'
import type { SendToEngine } from './pob-engine-readings'
import { fitIn, wearIn } from './person-in-engine'
import type { PobEngineCallResult, Poe2EngineRequestBody } from './pob-engine-worker-session'
import { EngineWear, type EngineWearOptions } from './pob-engine-wear'
import { EngineIdle, type EngineIdleOptions } from './pob-engine-idle'
import { normalizeEngineSnapshot } from './pob-engine-stats-normalize'
import { withHeraldPace, type PaceSource } from './herald-pace'
import { validateUntrustedPob2Xml } from './pob-engine-xml'

export type { PobEngineCallResult } from './pob-engine-worker-session'

export const DEFAULT_ENGINE_TIMEOUT_MS = 15_000
export const DEFAULT_STARTUP_TIMEOUT_MS = 20_000

export type PobEngineControllerOptions = EngineIdleOptions &
  EngineWearOptions &
  PaceSource & {
    readonly spawnConfig: PobEngineSpawnConfig
    readonly spawnProcess?: SpawnPobEngineProcess
    readonly defaultTimeoutMs?: number
    readonly startupTimeoutMs?: number
    readonly cleanAfterLoad?: boolean
    /** Each time a process is opened. */
    readonly onStarted?: () => void
  }

export type PobEngineControllerStats = {
  readonly running: boolean
  readonly pid: number | null
  readonly reloadsSinceStart: number
  readonly restartCount: number
  readonly idleShutdownCount: number
  readonly lastMemory: Poe2EngineMemorySnapshot | null
}

/**
 * Supervises one isolated PoB2 engine process:
 * - strictly serializes requests (one at a time on the single Lua state);
 * - enforces per-request timeout, crash restart, GC cleanup on reload;
 * - restarts one that grew, once nobody waits or before it takes too much, and shuts down when idle,
 *   sooner with next to no memory left in the PC.
 */
export class PobEngineController {
  private readonly session: PobEngineBuildSession
  private readonly wear: EngineWear
  private readonly idle: EngineIdle
  private readonly cleanAfterLoad: boolean
  private readonly asPlayed = (xml: string) => withHeraldPace(xml, this.options.heraldPace?.())

  private queue: Promise<void> = Promise.resolve()
  private closed = false
  private hasStartedOnce = false
  private restartCount = 0
  private idleShutdownCount = 0

  constructor(private readonly options: PobEngineControllerOptions) {
    this.wear = new EngineWear(options)
    this.idle = new EngineIdle(options, () => {
      if (!this.session.hasPending()) {
        void this.leave()
      }
    })
    this.cleanAfterLoad = options.cleanAfterLoad ?? true
    this.session = new PobEngineBuildSession({
      spawnConfig: options.spawnConfig,
      spawnProcess: options.spawnProcess ?? spawnNodeForkEngineProcess,
      defaultTimeoutMs: options.defaultTimeoutMs ?? DEFAULT_ENGINE_TIMEOUT_MS,
      startupTimeoutMs: options.startupTimeoutMs ?? DEFAULT_STARTUP_TIMEOUT_MS,
      onMemory: (mem) => {
        this.wear.memory = mem
      },
      onStarted: () => {
        if (this.hasStartedOnce) {
          this.restartCount += 1
        }
        this.hasStartedOnce = true
        this.wear.begin()
        options.onStarted?.()
      }
    })
  }

  /** Gives its memory back, whatever it is doing. The next request opens another process. */
  async leave(): Promise<void> {
    if (this.session.isRunning()) {
      this.idleShutdownCount += 1
      await this.session.stopCleanly()
    }
  }

  getStatus(): PobEngineControllerStats {
    return {
      running: this.session.isRunning(),
      pid: this.session.getPid(),
      reloadsSinceStart: this.wear.reloads,
      restartCount: this.restartCount,
      idleShutdownCount: this.idleShutdownCount,
      lastMemory: this.wear.memory
    }
  }

  async loadBuild(
    rawXml: string,
    options?: { timeoutMs?: number; cleanBefore?: boolean; cleanAfter?: boolean }
  ): Promise<PobEngineCallResult<Poe2EnginePhaseSnapshot>> {
    const given = validateUntrustedPob2Xml(rawXml)
    return this.enqueue(async () => {
      if (this.shouldRestartBeforeLoad()) {
        await this.session.stopCleanly()
      }
      const res = await this.session.send<unknown>(
        {
          op: 'load',
          xml: this.asPlayed(given),
          cleanBefore: options?.cleanBefore ?? false,
          cleanAfter: options?.cleanAfter ?? this.cleanAfterLoad
        },
        options?.timeoutMs
      )
      this.wear.loaded(this.session.size)
      return { ...res, data: normalizeEngineSnapshot(res.data) }
    })
  }

  /** What runs in it leaves the restart for `renew`, unless it goes much too far. */
  keepOpen<T>(work: () => Promise<T>): Promise<T> {
    return this.wear.keepOpen(work)
  }

  /** Whether it is time for another process. */
  isDue(): boolean {
    return this.session.isRunning() && this.wear.isDue()
  }

  /** Another process takes over with the same build in it, before somebody waits for that. */
  renew(): Promise<void> {
    return this.enqueue(async () => {
      if (this.isDue() && (await this.session.restartKeepingBuild())) {
        this.wear.loaded(this.session.size)
      }
    })
  }

  /** Cleans what was left in its memory, which the next load would do with somebody waiting. */
  clean(): Promise<unknown> {
    return this.enqueue(() => this.session.send({ op: 'gc' }))
  }

  /** The open build waits beside the ones loaded from here on. */
  putAside(): Promise<unknown> {
    return this.enqueue(() => this.session.send({ op: 'putAside' }))
  }

  /** It is open again as it was. False when its process is gone, and it with it. */
  takeBack(): Promise<boolean> {
    return this.enqueue(async () => {
      if (!this.session.hasAside()) {
        return false
      }
      await this.session.send({ op: 'takeBack' })
      return true
    })
  }

  async selectPhase(
    params: Poe2PhaseSelection,
    options?: { timeoutMs?: number }
  ): Promise<PobEngineCallResult<Poe2EnginePhaseSnapshot>> {
    return this.snapshot({ op: 'selectPhase', params }, options?.timeoutMs)
  }

  async swapItem(
    params: Poe2ItemSwapParams,
    options?: { timeoutMs?: number }
  ): Promise<PobEngineCallResult<Poe2EnginePhaseSnapshot>> {
    return this.snapshot({ op: 'swapItem', params }, options?.timeoutMs)
  }

  /** All of them with the numbers worked out once. `unread`: the places of those PoB does not read,
   *  left as they were. */
  async swapItems(
    items: Poe2PiecesToWear['items']
  ): Promise<{ readonly stats: Poe2CalculatedStats; readonly unread: readonly string[] }> {
    return this.enqueue(() => wearIn(this.session, items))
  }

  /** Never undone by itself: choosing a stage is what forgets it. */
  fitAttributes(params: Poe2AttributeFit): ReturnType<typeof fitIn> {
    return this.enqueue(() => fitIn(this.session, params))
  }

  async swapNode(
    params: Poe2NodeSwapParams,
    options?: { timeoutMs?: number }
  ): Promise<PobEngineCallResult<Poe2EnginePhaseSnapshot>> {
    return this.snapshot({ op: 'swapNode', params }, options?.timeoutMs)
  }

  /** A reading may take several requests: it holds the queue so the build cannot change midway. */
  read<T>(reading: (send: SendToEngine) => Promise<T>): Promise<T> {
    return this.enqueue(() =>
      reading(async (body) => {
        // Measuring is what fills the memory, and no load comes in between to restart the process.
        if (this.wear.isTooMuch() && (await this.session.restartKeepingBuild())) {
          this.wear.loaded(this.session.size)
        }
        return (await this.session.send<unknown>(body)).data
      })
    )
  }

  async swapSupport(
    params: Poe2SupportSwapParams
  ): Promise<PobEngineCallResult<Poe2EnginePhaseSnapshot>> {
    return this.snapshot({ op: 'swapSupport', params })
  }

  async undo(options?: {
    timeoutMs?: number
  }): Promise<PobEngineCallResult<Poe2EnginePhaseSnapshot>> {
    return this.snapshot({ op: 'undo' }, options?.timeoutMs)
  }

  async recalc(options?: {
    timeoutMs?: number
    weaponSet?: 1 | 2
  }): Promise<PobEngineCallResult<Poe2EnginePhaseSnapshot>> {
    const { timeoutMs, weaponSet } = options ?? {}
    return this.snapshot({ op: 'recalc', ...(weaponSet && { params: { weaponSet } }) }, timeoutMs)
  }

  async leafNodes(options?: {
    timeoutMs?: number
  }): Promise<PobEngineCallResult<{ readonly candidates: readonly Poe2LeafNodeCandidate[] }>> {
    return this.enqueue(() =>
      this.session.send<{ readonly candidates: readonly Poe2LeafNodeCandidate[] }>(
        { op: 'leafNodes' },
        options?.timeoutMs
      )
    )
  }

  async info(options?: { timeoutMs?: number }): Promise<PobEngineCallResult<Poe2EngineInfo>> {
    return this.enqueue(() => this.session.send<Poe2EngineInfo>({ op: 'info' }, options?.timeoutMs))
  }

  async sandboxCheck(options?: {
    timeoutMs?: number
  }): Promise<PobEngineCallResult<{ readonly checks: Readonly<Record<string, boolean>> }>> {
    return this.enqueue(() =>
      this.session.send<{ readonly checks: Readonly<Record<string, boolean>> }>(
        { op: 'sandboxCheck' },
        options?.timeoutMs
      )
    )
  }

  async summarizePhases(
    rawXml: string,
    phases: readonly Poe2PhaseSelection[],
    options?: { timeoutMs?: number }
  ): Promise<readonly Poe2CalculatedStats[]> {
    const given = validateUntrustedPob2Xml(rawXml)
    return this.enqueue(async () => {
      if (this.shouldRestartBeforeLoad()) {
        await this.session.stopCleanly()
      }
      const loaded = await this.session.send<unknown>(
        { op: 'load', xml: this.asPlayed(given), cleanAfter: this.cleanAfterLoad },
        options?.timeoutMs
      )
      this.wear.loaded(this.session.size)
      if (phases.length === 0) {
        return [normalizeEngineSnapshot(loaded.data).stats]
      }
      const results: Poe2CalculatedStats[] = []
      for (const phase of phases) {
        const snap = await this.session.send<unknown>(
          { op: 'selectPhase', params: phase },
          options?.timeoutMs
        )
        results.push(normalizeEngineSnapshot(snap.data).stats)
      }
      return results
    })
  }

  async triggerFault(
    kind: 'faultHang' | 'faultCrash',
    options?: { timeoutMs?: number }
  ): Promise<PobEngineCallResult<unknown>> {
    return this.enqueue(() => this.session.send({ op: kind }, options?.timeoutMs))
  }

  async close(): Promise<void> {
    this.closed = true
    this.idle.clear()
    await this.session.close()
  }

  private snapshot(
    body: Poe2EngineRequestBody,
    timeoutMs?: number
  ): Promise<PobEngineCallResult<Poe2EnginePhaseSnapshot>> {
    return this.enqueue(async () => {
      const res = await this.session.send<unknown>(body, timeoutMs)
      return { ...res, data: normalizeEngineSnapshot(res.data) }
    })
  }

  private shouldRestartBeforeLoad(): boolean {
    return this.session.isRunning() && this.wear.isTooMuch()
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    if (this.closed) {
      return Promise.reject(new Poe2EngineError('ENGINE_CLOSED', 'Motor PoB ja encerrado'))
    }
    this.idle.clear()
    const run = this.queue.catch(() => undefined).then(task)
    this.queue = run.then(
      () => this.armIdleTimer(),
      () => this.armIdleTimer()
    )
    return run
  }

  private armIdleTimer(): void {
    if (this.closed || !this.session.isRunning()) {
      this.idle.clear()
    } else {
      this.idle.arm()
    }
  }
}
