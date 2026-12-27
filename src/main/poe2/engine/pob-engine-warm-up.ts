import os from 'node:os'
import type { PobEngineControllerStats } from './pob-engine-controller'
import type { PhaseReadingsHost } from './pob-engine-phase-readings'

/** The number of a process Electron has just opened is not known at once. */
const LOOK_EVERY_MS = 50

function giveWay(pid: number, isGivingWay: boolean): void {
  const { PRIORITY_BELOW_NORMAL, PRIORITY_NORMAL } = os.constants.priority
  try {
    os.setPriority(pid, isGivingWay ? PRIORITY_BELOW_NORMAL : PRIORITY_NORMAL)
  } catch (error) {
    console.error('[poe2] the priority of the engine was not changed', error)
  }
}

/** `failed` is for a reason that waiting does not change, as far as it is known. */
export type WarmUpEnd = 'open' | 'not-now' | 'failed'

/** Opens the engine before anybody asks for it, giving way to the game until somebody does. */
export class EngineWarmUp {
  /** Since it was asked for here, and until somebody waits for it. */
  private isAhead = false
  private isOpening = false
  private stopGivingWay: (() => void) | null = null

  constructor(
    private readonly host: Omit<PhaseReadingsHost, 'isLatest'>,
    private readonly engine: () => Pick<PobEngineControllerStats, 'running' | 'pid'>
  ) {}

  /** Somebody waits for the engine now. */
  hurry(): void {
    this.isAhead = false
    this.stopGivingWay?.()
  }

  /** Nobody would miss it, so it may be stopped half way. */
  get isUnasked(): boolean {
    return this.isAhead && this.isOpening
  }

  run(): Promise<WarmUpEnd> {
    const end = this.host.inTurn(() => this.open())
    // Its own turn hurried it too. Whoever asks from here on, even before it begins, waits for it.
    this.isAhead = true
    return end.finally(() => this.hurry())
  }

  private async open(): Promise<WarmUpEnd> {
    if (this.engine().running) {
      return 'open'
    }
    try {
      const ready = (await this.host.canRunWorker()) ? await this.host.readyBuild() : null
      if (!ready || 'reason' in ready) {
        return 'not-now'
      }
      if (this.isAhead) {
        this.beginGivingWay()
      }
      this.isOpening = true
      // Nothing is asked: the build is loaded for whoever asks first.
      await this.host.read(async () => null, ready)
      return 'open'
    } catch (error) {
      console.error('[poe2] the engine was not opened ahead', error)
      // Stopped to give its memory to the game, there may be room for it later.
      return (await this.host.canRunWorker()) ? 'failed' : 'not-now'
    } finally {
      this.isOpening = false
    }
  }

  private beginGivingWay(): void {
    let slowed: number | null = null
    const timer = setInterval(() => {
      slowed = this.engine().pid
      if (slowed !== null) {
        clearInterval(timer)
        giveWay(slowed, true)
      }
    }, LOOK_EVERY_MS)
    this.stopGivingWay = () => {
      this.stopGivingWay = null
      clearInterval(timer)
      if (slowed !== null && this.engine().pid === slowed) {
        giveWay(slowed, false)
      }
    }
  }
}
