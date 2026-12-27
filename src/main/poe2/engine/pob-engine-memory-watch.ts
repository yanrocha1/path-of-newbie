import {
  isGameOpenNow,
  readAvailableMemoryBytes,
  type PobEngineLaunchGuardDeps
} from './pob-engine-guard'
import { LOW_MEMORY_BYTES } from './pob-engine-idle'

/** The game may ask for gigabytes at once, as when a new place loads. */
const LOOK_EVERY_MS = 2_000

/** With the game open, an engine is given up as soon as the PC runs out of memory, used a moment ago or
 *  not: the game closes by itself when it finds none. */
export class EngineMemoryWatch {
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(
    private readonly deps: PobEngineLaunchGuardDeps,
    private readonly engine: {
      readonly isRunning: () => boolean
      /** Settles once it is gone, or was let stay. */
      readonly giveUp: (isStillShort: () => boolean) => Promise<void>
    }
  ) {}

  /** For as long as the engine is open. */
  begin(): void {
    if (this.timer === null) {
      this.timer = setTimeout(() => {
        void this.look()
          .catch((error: unknown) =>
            console.error('[poe2] the engine did not give its memory back', error)
          )
          .finally(() => {
            this.timer = null
            if (this.engine.isRunning()) {
              this.begin()
            }
          })
      }, LOOK_EVERY_MS)
      this.timer.unref?.()
    }
  }

  private readonly isShort = (): boolean =>
    (this.deps.getFreeMemoryBytes ?? readAvailableMemoryBytes)() < LOW_MEMORY_BYTES

  private async look(): Promise<void> {
    // Not knowing counts as open.
    if (this.engine.isRunning() && this.isShort() && (await isGameOpenNow(this.deps)) !== false) {
      await this.engine.giveUp(this.isShort)
    }
  }
}
