import {
  isGameOpenNow,
  MIN_POB_ENGINE_FREE_BYTES_IN_GAME,
  readAvailableMemoryBytes,
  type PobEngineLaunchGuardDeps
} from './pob-engine-guard'

export const DEFAULT_IDLE_TIMEOUT_MS = 5 * 60_000
/** The same with next to no memory left in the PC: the engine holds some 370 MB of it, and a game that
 *  finds none closes by itself. */
export const DEFAULT_IDLE_TIMEOUT_LOW_MEMORY_MS = 60_000
/** Half of what it takes to open with the game open: an engine that leaves could not come back, and the
 *  copied items would lose their numbers. */
export const LOW_MEMORY_BYTES = 1.5 * 1024 ** 3

export type EngineIdleOptions = PobEngineLaunchGuardDeps & {
  /** 0 keeps it for ever. */
  readonly idleTimeoutMs?: number
  readonly idleTimeoutLowMemoryMs?: number
  /** Whether items copied in the game are answered: without it, nobody waits for the engine there. */
  readonly isAwaitedInGame?: () => boolean
}

/** When an engine nobody uses may go. */
export class EngineIdle {
  private timer: ReturnType<typeof setTimeout> | null = null
  /** Another one each time the engine is used, so an answer about the game from before is let go. */
  private wait = {}
  private readonly most: number
  private readonly least: number

  constructor(
    private readonly options: EngineIdleOptions,
    private readonly leave: () => void
  ) {
    this.most = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS
    this.least = options.idleTimeoutLowMemoryMs ?? DEFAULT_IDLE_TIMEOUT_LOW_MEMORY_MS
  }

  clear(): void {
    this.wait = {}
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  /** Looks again each minute: the game may open, or grow, while the engine waits. */
  arm(idleSoFar = 0): void {
    this.clear()
    if (this.most <= 0) {
      return
    }
    const { wait } = this
    const left = this.most - idleSoFar
    const ms = left > 0 ? Math.min(this.least, left) : this.least
    this.timer = setTimeout(() => {
      this.timer = null
      void this.mayLeave(idleSoFar + ms).then((may) => {
        if (wait !== this.wait) {
          return
        }
        if (may) {
          this.leave()
        } else {
          this.arm(idleSoFar + ms)
        }
      })
    }, ms)
    this.timer.unref?.()
  }

  private async mayLeave(idle: number): Promise<boolean> {
    const free = (this.options.getFreeMemoryBytes ?? readAvailableMemoryBytes)()
    if (free < LOW_MEMORY_BYTES) {
      return true
    }
    if (idle < this.most) {
      return false
    }
    const isOpen = await isGameOpenNow(this.options)
    // With the game open the next item is a matter of time, and opening takes seconds.
    if (isOpen && this.options.isAwaitedInGame?.()) {
      return false
    }
    // Otherwise it only stays when there would be no memory for it to come back.
    return isOpen === false || free >= MIN_POB_ENGINE_FREE_BYTES_IN_GAME
  }
}
