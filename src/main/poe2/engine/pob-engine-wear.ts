import type { Poe2EngineMemorySnapshot } from '../../../shared/poe2/engine'

/** Over what the process had with its first build in it. It stops growing after some three builds, 100 MB
 *  above that, and a hundred more change nothing: past this, something else is growing. */
const MOST_GROWN_MB = 250
/** The process ends by itself a little further on, at `MOST_ENGINE_MEMORY_MB`. */
const MOST_WORKING_SET_MB = 900
/** More than a build of ten stages needs. A smaller one that comes after should not keep it. */
const LARGE_MB = 700
/** How much further it goes while a restart would be waited for by who copied an item. */
const MORE_WHILE_KEPT_MB = 100

export type EngineWearOptions = {
  readonly maxWorkingSetMB?: number
  readonly maxGrownMB?: number
}

/** How much one process grew. What a build needs is not growth: another process would have it too, and
 *  opening one takes seconds. */
export class EngineWear {
  memory: Poe2EngineMemorySnapshot | null = null
  reloads = 0
  /** What it had with its first build in it. */
  private freshMB: number | null = null
  private freshSize = 0
  private size = 0
  private keptOpenBy = 0
  private readonly mostMB: number
  private readonly mostGrownMB: number

  constructor({ maxWorkingSetMB, maxGrownMB }: EngineWearOptions) {
    this.mostMB = maxWorkingSetMB ?? MOST_WORKING_SET_MB
    this.mostGrownMB = maxGrownMB ?? MOST_GROWN_MB
  }

  /** Another process was opened. */
  begin(): void {
    this.memory = null
    this.reloads = 0
    this.freshMB = null
  }

  loaded(size: number): void {
    this.reloads += 1
    this.size = size
    if (this.freshMB === null) {
      this.freshMB = this.workingSetMB()
      this.freshSize = size
    }
  }

  /** Good to restart, once nobody waits. */
  isDue(): boolean {
    const now = this.workingSetMB()
    const isLeftFromLarger = now >= LARGE_MB && this.size < this.freshSize / 2
    return this.freshMB !== null && (now >= this.freshMB + this.mostGrownMB || isLeftFromLarger)
  }

  /** Not to go on like this, whoever waits. */
  isTooMuch(): boolean {
    const more = this.keptOpenBy > 0 ? MORE_WHILE_KEPT_MB : 0
    return this.isDue() && this.workingSetMB() >= this.mostMB + more
  }

  async keepOpen<T>(work: () => Promise<T>): Promise<T> {
    this.keptOpenBy += 1
    try {
      return await work()
    } finally {
      this.keptOpenBy -= 1
    }
  }

  private workingSetMB(): number {
    return this.memory?.workingSetMB ?? 0
  }
}
