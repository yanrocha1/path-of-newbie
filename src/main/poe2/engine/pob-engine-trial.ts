import type { PobEngineController } from './pob-engine-controller'

export type SimulateInWorker = () => ReturnType<PobEngineController['undo']>

/** The swaps the person is trying out. Measuring needs the build as it is in the file, so the worker
 *  may lose them; they come back, in order, before the next one. */
export class SwapTrial {
  private swaps: SimulateInWorker[] = []
  private held = false

  get isOpen(): boolean {
    return this.swaps.length > 0
  }

  /** The worker's build is not the one in the file. */
  get isInWorker(): boolean {
    return this.held
  }

  workerReloaded(): void {
    this.held = false
  }

  forget(): void {
    this.swaps = []
    this.held = false
  }

  async resume(): Promise<void> {
    if (this.held || !this.isOpen) {
      return
    }
    this.held = true
    try {
      for (const swap of this.swaps) {
        await swap()
      }
    } catch (error) {
      this.swaps = []
      throw error
    }
  }

  /** `swap` is null when the person undid the last one. */
  done(swap: SimulateInWorker | null, undoDepth: number): void {
    if (swap) {
      this.swaps.push(swap)
    }
    this.swaps = this.swaps.slice(0, undoDepth)
    this.held = this.isOpen
  }
}
