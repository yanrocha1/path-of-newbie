import type { PobEngineController, PobEngineControllerOptions } from './pob-engine-controller'
import type { PobEngineLaunchGuardDeps } from './pob-engine-guard'
import { EngineMemoryWatch } from './pob-engine-memory-watch'
import type { PhaseReadingsHost } from './pob-engine-phase-readings'
import { EngineWarmUp, type WarmUpEnd } from './pob-engine-warm-up'

/** The engine beside the open game: ready for the next copied item, and gone when the game needs the
 *  memory. */
export class EngineInGame {
  private readonly warming: EngineWarmUp
  private readonly memory: EngineMemoryWatch
  private isAwaited = false

  constructor(
    deps: PobEngineLaunchGuardDeps,
    private readonly host: Omit<PhaseReadingsHost, 'isLatest'>,
    private readonly engine: () => PobEngineController
  ) {
    this.warming = new EngineWarmUp(host, () => engine().getStatus())
    this.memory = new EngineMemoryWatch(deps, {
      isRunning: () => engine().getStatus().running,
      giveUp: (isStillShort) => this.giveUp(isStillShort)
    })
  }

  readonly controllerOptions: Partial<PobEngineControllerOptions> = {
    isAwaitedInGame: () => this.isAwaited,
    onStarted: () => this.memory.begin()
  }

  /** Opens the engine, if it is closed, before anybody asks for it. */
  warmUp(): Promise<WarmUpEnd> {
    return this.warming.run()
  }

  /** Somebody waits for the engine now. */
  hurry(): void {
    this.warming.hurry()
  }

  /** Whether to keep it open for as long as the game is, for the items copied there. */
  awaitItems(isAwaited: boolean): void {
    this.isAwaited = isAwaited
  }

  /** What somebody waits for ends first; what comes next finds no engine, and says why. */
  private giveUp(isStillShort: () => boolean): Promise<void> {
    return this.warming.isUnasked
      ? this.engine().leave()
      : this.host.inTurn(async () => (isStillShort() ? this.engine().leave() : undefined))
  }
}
