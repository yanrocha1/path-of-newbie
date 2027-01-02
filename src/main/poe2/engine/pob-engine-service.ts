import path from 'node:path'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import type { Poe2Build, Poe2TreeVersion } from '../../../shared/poe2/build'
import type {
  Poe2CalculatedStats,
  Poe2EngineUnavailableReason,
  Poe2ItemSwapParams,
  Poe2NodeSwapParams,
  Poe2PhaseCalculationResult,
  Poe2PhaseSelection,
  Poe2SupportSwapParams
} from '../../../shared/poe2/engine'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import type { Poe2BuildStore, SavedBuild } from '../build/build-store'
import { CompactTreeReader } from './compact-tree-reader'
import { PobEngineController } from './pob-engine-controller'
import {
  mayStartPobEngine,
  mapErrorToReason,
  notCalculated,
  type PobEngineLaunchGuardDeps
} from './pob-engine-guard'
import {
  getPobEngineResourcePaths,
  isPobEngineBundled,
  type PobEngineResourcePaths
} from './pob-engine-paths'
import { EngineInGame } from './pob-engine-in-game'
import { EngineTurns } from './pob-engine-turns'
import { PhaseReadings, type PhaseReadingsHost, type ReadyBuild } from './pob-engine-phase-readings'
import type { PobEngineServiceOptions } from './pob-engine-service-options'
import {
  defaultPhaseFromBuild,
  phaseSelectionKey,
  syncCompanionCalculatedSummary
} from './pob-engine-summary-sync'
import { SwapTrial, type SimulateInWorker } from './pob-engine-trial'
import { withHeraldPace } from './herald-pace'
import { fingerprintXml } from './pob-engine-xml'
import { DressedEngine } from './pob-engine-dressed'

/**
 * Coordinates PoB2 calculation for the current stored build:
 * - caches calculated numbers per build phase so switching back is instant;
 * - respects the free-memory guard before starting a worker;
 * - never crashes or blocks the app (returns 'not-calculated' on any failure);
 * - keeps the AI companion summary updated with live numbers and official tree notables/keystones.
 */
export class PobEngineService {
  private readonly buildStore: Poe2BuildStore
  private readonly resourcePaths: PobEngineResourcePaths
  private readonly memoryGuard: PobEngineLaunchGuardDeps
  private readonly enabled: boolean
  private readonly onChanged?: (result: Poe2PhaseCalculationResult) => void
  private readonly controller: PobEngineController
  /** By the text of the build too: who goes back to one finds its numbers there. */
  private readonly phaseCache = new BoundedMap<string, Poe2CalculatedStats>({ maxEntries: 100 })
  private readonly readingsHost: PhaseReadingsHost = {
    inTurn: (task) => this.inTurn(task),
    readyBuild: (phaseOf) => this.readyBuild(phaseOf),
    canRunWorker: () => this.canRunWorker(),
    isLatest: ({ arrival }) => this.arrivals === arrival,
    read: async (reading, { xml, fp, phase }) => {
      if (this.trial.isInWorker) {
        this.loadedXmlFingerprint = null
      }
      await this.bringWorkerTo(xml, fp, phase)
      return this.controller.read(reading)
    }
  }
  /** What each mod, support and passive is worth, without changing the numbers on the screen. */
  readonly readings = new PhaseReadings(this.readingsHost)
  readonly inGame: EngineInGame
  /** The engine lent to others, and the person as they are now in it. */
  private readonly dressed = new DressedEngine({
    ...this.readingsHost,
    inTurn: (task, of) => this.turns.take(task, of),
    engine: () => this.controller,
    loaded: () => this.loadedXmlFingerprint,
    setLoaded: (what) => (this.loadedXmlFingerprint = what)
  })
  /** For a plan, which is written in the build: it is of the stage the file itself uses, and goes on
   *  whatever stage the person looks at meanwhile. */
  readonly plans = new PhaseReadings({
    ...this.dressed.calm.quietHost(this.readingsHost),
    readyBuild: () => this.readyBuild(defaultPhaseFromBuild)
  })
  readonly borrow: DressedEngine['borrow'] = (loan) => this.dressed.borrow(loan)
  readonly borrowAside: DressedEngine['borrowAside'] = (...asked) =>
    this.dressed.borrowAside(...asked)
  readonly borrowShown: DressedEngine['borrowShown'] = (loan) => this.dressed.borrowShown(loan)
  readonly hurryAside = (): void => this.dressed.hurryAside()
  readonly prepareAs: DressedEngine['prepare'] = (dressed) => this.dressed.prepare(dressed)
  readonly borrowAs: DressedEngine['borrowAs'] = (...asked) => this.dressed.borrowAs(...asked)
  readonly readAs: DressedEngine['readAs'] = (...asked) => this.dressed.readAs(...asked)
  readonly readAside: DressedEngine['readAside'] = (...asked) => this.dressed.readAside(...asked)
  private readonly trees: CompactTreeReader
  private readonly unsubscribeBuild: () => void

  private loadedXmlFingerprint: string | null = null
  private readonly phaseTold = new Set<(phaseKey: string) => void>()
  private arrivals = 0
  private workerPhaseKey: string | null = null
  private currentPhase: Poe2PhaseSelection = {}
  /** The build that stage belongs to: a new one starts from its own. */
  private phaseBuild: string | null = null
  private readonly trial = new SwapTrial()
  private latestResult: Poe2PhaseCalculationResult = notCalculated('', 'no-build')

  constructor(options: PobEngineServiceOptions) {
    this.buildStore = options.buildStore
    this.resourcePaths = options.resourcePaths ?? getPobEngineResourcePaths()
    this.trees = new CompactTreeReader(this.resourcePaths.treesDir)
    this.memoryGuard = options.memoryGuard ?? {}
    this.enabled = options.enabled ?? isPobEngineBundled(this.resourcePaths)
    this.onChanged = options.onChanged
    this.inGame = new EngineInGame(this.memoryGuard, this.readingsHost, () => this.controller)
    const { workerEntryPath, pobRoot, harnessPath } = this.resourcePaths
    const isolatedDir = path.join(this.buildStore.getUserDataDir(), 'pob-engine-runtime')
    this.controller = new PobEngineController({
      spawnConfig: { workerEntryPath, pobRoot, harnessPath, isolatedDir },
      spawnProcess: options.spawnProcess,
      heraldPace: () => this.buildStore.heraldPace?.(),
      ...this.memoryGuard,
      ...this.inGame.controllerOptions,
      ...options.controllerOptions
    })

    this.unsubscribeBuild = this.buildStore.subscribe((build) => {
      this.arrivals += 1
      this.loadedXmlFingerprint = null
      this.workerPhaseKey = null
      this.trial.forget()
      if (!build) {
        this.publish(notCalculated('', 'no-build'))
        return
      }
      void this.inTurn(() => this.calculatePhase())
    })
  }

  /** The text the engine really gets. */
  asPlayed = (xml: string): string => withHeraldPace(xml, this.buildStore.heraldPace?.())

  /** Where Path of Building's own lists are. */
  get pobRoot(): string {
    return this.resourcePaths.pobRoot
  }

  getLatestResult(): Poe2PhaseCalculationResult {
    return this.latestResult
  }

  getTreeData(version: Poe2TreeVersion): Promise<Poe2CompactTree | null> {
    return this.trees.read(version)
  }

  /** Waits its turn: right after a change of build, the last numbers are still the old build's. */
  getCalculated(): Promise<Poe2PhaseCalculationResult> {
    return this.inTurn(async () =>
      this.latestResult.status === 'calculated' ? this.latestResult : this.calculatePhase()
    )
  }

  /** Told which stage the numbers on the screen are of, each time they are there. */
  onPhase(listener: (phaseKey: string) => void): void {
    this.phaseTold.add(listener)
  }

  selectPhase(selection: Poe2PhaseSelection): Promise<Poe2PhaseCalculationResult> {
    const asked = this.buildStore.getSaved()
    return this.inTurn(async () => this.calculatePhase({ selection, of: await asked }))
  }

  /** A stage chosen in a build that is no longer there says nothing about the new one, which starts
   *  from its own, as when no stage was chosen. */
  private async calculatePhase(chosen?: {
    readonly selection: Poe2PhaseSelection
    readonly of: SavedBuild | null
  }): Promise<Poe2PhaseCalculationResult> {
    const { arrivals: arrival } = this
    const saved = await this.buildStore.getSaved()
    if (!saved?.xml) {
      return this.publish(notCalculated('', 'no-build'))
    }
    const { build, xml } = saved
    const selection = chosen?.of?.xml === xml ? chosen.selection : defaultPhaseFromBuild(build)
    const phaseKey = phaseSelectionKey(selection)
    if (!this.enabled) {
      return this.publish(notCalculated(phaseKey, 'engine-disabled'))
    }

    // poe2: drop any active simulation before switching phases so simulated stats are never cached as real.
    if (this.trial.isInWorker) {
      this.loadedXmlFingerprint = null
      this.workerPhaseKey = null
    }
    this.trial.forget()

    const fp = fingerprintXml(this.asPlayed(xml))
    const cacheKey = `${fp}|${phaseKey}`
    const cached = this.phaseCache.get(cacheKey)
    if (cached) {
      this.phaseBuild = fp
      return this.showPhase(build, selection, { stats: cached, fromCache: true }, arrival)
    }

    if (!(await this.canRunWorker())) {
      return this.publish(notCalculated(phaseKey, 'low-memory'))
    }

    try {
      await this.loadIfNeeded(xml, fp)
      const stats = await this.selectInWorker(selection)
      this.phaseBuild = fp
      this.phaseCache.set(cacheKey, stats)
      return await this.showPhase(build, selection, { stats, fromCache: false }, arrival)
    } catch (error) {
      return this.publish(notCalculated(phaseKey, mapErrorToReason(error)), arrival)
    }
  }

  private async showPhase(
    build: Poe2Build,
    phase: Poe2PhaseSelection,
    numbers: { readonly stats: Poe2CalculatedStats; readonly fromCache: boolean },
    arrival: number
  ): Promise<Poe2PhaseCalculationResult> {
    const phaseKey = phaseSelectionKey(phase)
    const isLatest = (): boolean => this.arrivals === arrival
    if (isLatest()) {
      this.currentPhase = phase
      this.phaseTold.forEach((tell) => tell(phaseKey))
    }
    const summaryKey = await syncCompanionCalculatedSummary({
      userDataDir: this.buildStore.getUserDataDir(),
      build,
      phase,
      calculated: numbers.stats,
      loadTree: (version) => this.getTreeData(version),
      isLatest
    })
    const shown = { status: 'calculated', phaseKey, ...numbers } as const
    return this.publish(summaryKey ? { ...shown, summaryKey } : shown, arrival)
  }

  readonly swapItem = (params: Poe2ItemSwapParams): Promise<Poe2PhaseCalculationResult> =>
    this.trySwap(() => this.controller.swapItem(params))

  readonly swapNode = (params: Poe2NodeSwapParams): Promise<Poe2PhaseCalculationResult> =>
    this.trySwap(() => this.controller.swapNode(params))

  readonly swapSupport = (params: Poe2SupportSwapParams): Promise<Poe2PhaseCalculationResult> =>
    this.trySwap(() => this.controller.swapSupport(params))

  async undo(): Promise<Poe2PhaseCalculationResult> {
    return this.inTurn(() => this.simulate(null))
  }

  async close(): Promise<void> {
    this.unsubscribeBuild()
    await this.controller.close()
  }

  private trySwap(swap: SimulateInWorker): Promise<Poe2PhaseCalculationResult> {
    return this.inTurn(() => this.simulate(swap))
  }

  /** Without a swap, undoes the last one. */
  private async simulate(swap: SimulateInWorker | null): Promise<Poe2PhaseCalculationResult> {
    const { arrivals: arrival } = this
    const ready = await this.readyBuild()
    const phaseKey = phaseSelectionKey('reason' in ready ? this.currentPhase : ready.phase)
    if ('reason' in ready) {
      return this.publish(notCalculated(phaseKey, ready.reason))
    }
    if (!(await this.canRunWorker())) {
      return this.publish(notCalculated(phaseKey, 'low-memory'))
    }
    try {
      await this.bringWorkerTo(ready.xml, ready.fp, ready.phase)
      await this.trial.resume()
      const { stats, undoDepth } = (await (swap ? swap() : this.controller.undo())).data
      this.trial.done(swap, undoDepth)
      const tried = this.trial.isOpen ? `${phaseKey}:sim` : phaseKey
      return this.publish(
        { status: 'calculated', phaseKey: tried, stats, fromCache: false },
        arrival
      )
    } catch (error) {
      return this.publish(notCalculated(phaseKey, mapErrorToReason(error)), arrival)
    }
  }

  private async readyBuild(
    phaseOf?: (build: Poe2Build) => Poe2PhaseSelection
  ): Promise<ReadyBuild | { readonly reason: Poe2EngineUnavailableReason }> {
    const { arrivals: arrival } = this
    const saved = await this.buildStore.getSaved()
    if (!saved?.xml) {
      return { reason: 'no-build' }
    }
    const { build, xml } = saved
    const fp = fingerprintXml(this.asPlayed(xml))
    const inView = this.phaseBuild === fp ? this.currentPhase : defaultPhaseFromBuild(build)
    const phase = phaseOf ? phaseOf(build) : inView
    return this.enabled ? { xml, fp, phase, arrival } : { reason: 'engine-disabled' }
  }

  private async loadIfNeeded(xml: string, fp: string): Promise<void> {
    if (this.loadedXmlFingerprint !== fp || !this.controller.getStatus().running) {
      await this.dressed.openBuild(xml, fp)
      this.loadedXmlFingerprint = fp
      this.workerPhaseKey = null
      this.trial.workerReloaded()
    }
  }

  private async bringWorkerTo(xml: string, fp: string, phase: Poe2PhaseSelection): Promise<void> {
    await this.loadIfNeeded(xml, fp)
    if (this.workerPhaseKey !== phaseSelectionKey(phase) && Object.keys(phase).length > 0) {
      await this.selectInWorker(phase)
    }
  }

  private async selectInWorker(phase: Poe2PhaseSelection): Promise<Poe2CalculatedStats> {
    // One that fails half way leaves the worker in no known stage.
    this.workerPhaseKey = null
    const { data } = await this.controller.selectPhase(phase)
    this.workerPhaseKey = phaseSelectionKey(phase)
    return data.stats
  }

  private async canRunWorker(): Promise<boolean> {
    return this.controller.getStatus().running || mayStartPobEngine(this.memoryGuard)
  }

  // poe2: one request at a time, whole. A stage chosen while a swap was still running gave that swap's
  // numbers the wrong stage, since each request is several steps in the engine.
  private readonly turns = new EngineTurns(() => this.inGame.hurry())

  /** Somebody waits for all that is asked here: what can wait gives it the engine. */
  private inTurn<T>(task: () => Promise<T>): Promise<T> {
    return this.dressed.whileAsked(() => this.turns.take(task))
  }

  /** Once another build arrived it is only for who asked: the screens already show that one. */
  private publish(
    result: Poe2PhaseCalculationResult,
    arrival = this.arrivals
  ): Poe2PhaseCalculationResult {
    if (arrival === this.arrivals) {
      this.latestResult = result
      this.onChanged?.(result)
    }
    return result
  }
}
