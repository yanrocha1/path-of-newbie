import type { Poe2PhaseReading, Poe2UnreadReason } from '../../../shared/poe2/engine'
import { searchInTurns } from './build-optimizer-turns'
import { EngineCalm } from './pob-engine-calm'
import type { PobEngineController } from './pob-engine-controller'
import { hasFallen } from './pob-engine-guard'
import {
  GAVE_WAY,
  lendEngine,
  type DressedBuild,
  type EngineLoan,
  type LentEngine,
  type Patience,
  type PatientLoan
} from './pob-engine-loan'
import type { PhaseReadingsHost, ReadyBuild } from './pob-engine-phase-readings'
import type { EngineReading } from './pob-engine-readings'
import { phaseSelectionKey } from './pob-engine-summary-sync'
import type { TurnOf } from './pob-engine-turns'

/** Each time the person is put in the engine leaves some 40 MB behind, and what its memory grew it never
 *  gives back: cleaned this often, it stays far from the size that asks for another process. */
const DRESSED_BEFORE_CLEANING = 2

type Host = Omit<PhaseReadingsHost, 'inTurn'> & {
  readonly engine: () => PobEngineController
  /** Before what still waits for its turn and is of less hurry. */
  readonly inTurn: <T>(task: () => Promise<T>, of?: TurnOf) => Promise<T>
  /** What the engine has loaded now; null when nobody can tell. */
  readonly loaded: () => string | null
  readonly setLoaded: (what: string | null) => void
}

/** The person as they are now, left in the engine for the next question about them. */
export class DressedEngine {
  private found: unknown = null
  /** The build under the person, while nobody else had the engine. */
  private open: { readonly base: string; readonly wanted: string } | null = null
  /** They wait beside another build, to be back without being loaded again. */
  private isAside = false
  private readonly calm = new EngineCalm()
  private preparing = 0
  /** Who the last copied item is for. */
  private wantedKey: string | null = null
  private isRenewing = false
  private dressedSinceClean = 0

  constructor(private readonly host: Host) {}

  readonly whileAsked: EngineCalm['whileAsked'] = (work) =>
    this.calm.whileAsked(work).finally(() => this.renewWhenCalm())
  readonly hurryAside = (): void => this.calm.hurry()

  /** The whole engine for one turn; the numbers on the screen stay as they are. */
  borrow<T>(loan: EngineLoan<T>): Promise<LentEngine<T>> {
    return this.calm.whileAsked(() => this.host.inTurn(() => this.lend(loan)))
  }

  private async lend<T>(loan: EngineLoan<T>): Promise<LentEngine<T>> {
    await this.bringBack()
    return this.lendNow(loan)
  }

  private async lendNow<T>(loan: EngineLoan<T>, needsBuild = true): Promise<LentEngine<T>> {
    const ready = await this.ready()
    this.host.setLoaded(null) // The borrower may load another build.
    if ('reason' in ready) {
      return ready.reason === 'no-build' && !needsBuild
        ? lendEngine(this.host.engine(), '', loan)
        : ready
    }
    return lendEngine(this.host.engine(), ready.xml, loan)
  }

  /** As `borrow`, for what can wait: a copied item and the screens go first, also half way. Rejects once
   *  the signal of its patience is aborted. Who brings a build of their own does not need one on the
   *  screens, and is lent an empty text then. */
  borrowAside<T>(
    loan: PatientLoan<T>,
    patience?: Patience,
    needsBuild = true
  ): Promise<LentEngine<T>> {
    return this.calm.aside(
      (isAwaited) => this.host.inTurn(() => this.lendUnlessAwaited(loan, isAwaited, needsBuild)),
      patience
    )
  }

  /** As `borrowAside`, for the numbers somebody looks at: only a copied item goes before them, and what
   *  completes its card goes in while they wait for the copying to end. */
  borrowShown<T>(loan: PatientLoan<T>): Promise<LentEngine<T>> {
    const lend = (isAwaited: () => boolean): Promise<LentEngine<T | typeof GAVE_WAY>> =>
      this.host.inTurn(() => this.lendUnlessAwaited(loan, isAwaited, true), 'numbers')
    return this.calm.aside((isBusy) => this.calm.whileAsked(() => lend(isBusy)), undefined, true)
  }

  private async lendUnlessAwaited<T>(
    loan: PatientLoan<T>,
    isAwaited: () => boolean,
    needsBuild: boolean
  ): Promise<LentEngine<T | typeof GAVE_WAY>> {
    await this.cleanUnless(isAwaited)
    if (isAwaited()) {
      return GAVE_WAY
    }
    const lent = await this.host
      .engine()
      .keepOpen(() => this.lendBeside((engine, xml) => loan(engine, xml, isAwaited), needsBuild))
    await this.cleanUnless(isAwaited)
    this.renewWhenCalm()
    return lent
  }

  /** Its process grew too much: another one takes over while nobody copies, and not at the next item. */
  private renewWhenCalm(): void {
    const engine = this.host.engine()
    if (this.isRenewing || !engine.isDue()) {
      return
    }
    this.isRenewing = true
    this.calm
      .aside((isAwaited) => this.host.inTurn(async () => (isAwaited() ? GAVE_WAY : engine.renew())))
      .catch((error: unknown) => {
        console.error('[poe2] the engine was not renewed', error)
        this.host.setLoaded(null)
      })
      .finally(() => (this.isRenewing = false))
  }

  private async cleanUnless(isAwaited: () => boolean): Promise<void> {
    const engine = this.host.engine()
    if (!isAwaited() && engine.getStatus().running) {
      this.dressedSinceClean = 0
      await engine.clean().catch(() => undefined)
    }
  }

  /** As `lend`, and the person who was there is back afterwards without being loaded again. */
  private async lendBeside<T>(loan: EngineLoan<T>, needsBuild: boolean): Promise<LentEngine<T>> {
    await this.bringBack()
    await this.putAside()
    try {
      return await this.lendNow(loan, needsBuild)
    } finally {
      await this.bringBack()
    }
  }

  /** The build of the screens, with the person beside it: who copies an item next finds them. */
  async openBuild(xml: string, fp: string): Promise<void> {
    await this.bringBack()
    if (this.open?.wanted.startsWith(`${fp}|`)) {
      await this.putAside()
    }
    this.host.setLoaded(null)
    // An item may wait for it, and what it leaves is cleaned before the next one.
    await this.host.engine().loadBuild(xml, this.isAside ? { cleanAfter: false } : undefined)
  }

  private isThere(what: string | undefined): boolean {
    return (
      what !== undefined && this.host.loaded() === what && this.host.engine().getStatus().running
    )
  }

  private async putAside(): Promise<void> {
    if (this.isThere(this.open?.wanted)) {
      this.isAside = await this.host
        .engine()
        .putAside()
        .then(
          () => true,
          () => false
        )
    }
  }

  private async bringBack(): Promise<void> {
    if (!this.isAside) {
      return
    }
    this.isAside = false
    const isBack = await this.host
      .engine()
      .takeBack()
      .catch((error: unknown) => {
        console.error('[poe2] the person was not brought back to the engine', error)
        return false
      })
    this.host.setLoaded(isBack && this.open ? this.open.wanted : null)
  }

  /** Puts the person in an engine that is open, before anybody asks about them. */
  prepare<D>(dressed: DressedBuild<D>): Promise<void> {
    const mine = (this.preparing += 1)
    const isNew = this.open?.wanted.endsWith(`|${dressed.key}`) ? 0 : 1
    this.calm.arriving += isNew
    return this.host.inTurn(async () => {
      this.calm.arriving -= isNew
      // Who waits brings the person as they are by then.
      if (
        mine !== this.preparing ||
        this.calm.isItemWaiting() ||
        !this.host.engine().getStatus().running
      ) {
        return
      }
      const ready = await this.ready()
      if (!('reason' in ready)) {
        // An item copied meanwhile for them as they are by now does not wait for how they were.
        const isOld = (): boolean => this.calm.isItemWaiting() && this.wantedKey !== dressed.key
        await this.host
          .engine()
          .keepOpen(() => this.dress(dressed, ready, isOld))
          .catch((error: unknown) => console.error('[poe2] the engine was not made ready', error))
        if (this.dressedSinceClean >= DRESSED_BEFORE_CLEANING) {
          await this.cleanUnless(() => this.calm.isItemWaiting())
        }
      }
    })
  }

  /** As `borrow`, with the person already there. */
  async borrowAs<T, D>(
    dressed: DressedBuild<D>,
    signal: AbortSignal,
    loan: (engine: PobEngineController, found: D) => Promise<T>
  ): Promise<T | { readonly reason: Poe2UnreadReason }> {
    this.wantedKey = dressed.key
    try {
      return await this.calm.whileItemWaits(() => this.lendAs(dressed, signal, loan))
    } finally {
      this.renewWhenCalm()
    }
  }

  private lendAs<T, D>(
    dressed: DressedBuild<D>,
    signal: AbortSignal,
    loan: (engine: PobEngineController, found: D) => Promise<T>
  ): Promise<T | { readonly reason: Poe2UnreadReason }> {
    return this.host.inTurn(async () => {
      // A newer one took its place while this waited for its turn.
      if (signal.aborted) {
        return { reason: 'cancelled' }
      }
      const ready = await this.ready()
      const engine = this.host.engine()
      return 'reason' in ready
        ? ready
        : engine.keepOpen(() =>
            lendEngine(engine, ready.xml, () =>
              this.unlessFallen(async () => loan(engine, await this.dress(dressed, ready)))
            )
          )
    }, 'item')
  }

  /** Questions about the person, each in its own turn: a copied item never waits for all. */
  readAs<T, D>(
    dressed: DressedBuild<D>,
    reading: EngineReading<T>,
    signal?: AbortSignal
  ): Promise<Poe2PhaseReading<T>> {
    const host: PhaseReadingsHost = {
      ...this.host,
      readyBuild: () => this.host.readyBuild(() => dressed.phase),
      read: async (ask, build) => {
        const engine = this.host.engine()
        return engine.keepOpen(() =>
          this.unlessFallen(async () => {
            await this.dress(dressed, build)
            return engine.read(ask)
          })
        )
      }
    }
    return this.calm
      .whileAsked(() => searchInTurns(host, reading, signal))
      .finally(() => this.renewWhenCalm())
  }

  /** One question about somebody else, for what nobody waits for: who is about to copy an item goes
   *  first, and finds the person still there. */
  async readAside<T, D>(
    { phase, open, dress }: DressedBuild<D>,
    reading: EngineReading<T>
  ): Promise<Poe2PhaseReading<T>> {
    const read = await this.borrowAside<{ readonly values: T | null }>(
      async (engine, xml, isAwaited) => {
        await open(engine, xml)
        if (isAwaited()) {
          return GAVE_WAY
        }
        await dress(engine)
        return { values: await engine.read(reading) }
      }
    )
    if ('reason' in read) {
      return { status: 'not-calculated', reason: read.reason }
    }
    return read.values
      ? { status: 'calculated', phaseKey: phaseSelectionKey(phase), values: read.values }
      : { status: 'not-calculated', reason: 'engine-error' }
  }

  private async ready(): ReturnType<Host['readyBuild']> {
    return (await this.host.canRunWorker()) ? this.host.readyBuild() : { reason: 'low-memory' }
  }

  /** Once more on a new engine: taken for a refusal, the item would be measured with the tree of the
   *  build instead of their own. */
  private async unlessFallen<T>(ask: () => Promise<T>): Promise<T> {
    try {
      return await ask()
    } catch (error) {
      if (!hasFallen(error) || !(await this.host.canRunWorker())) {
        throw error
      }
      return ask()
    }
  }

  private async dress<D>(
    { key, base: under, open, dress, serves }: DressedBuild<D>,
    { xml, fp }: Pick<ReadyBuild, 'xml' | 'fp'>,
    /** Nobody wants them any more: what is on them is left half way, on a build that may be the same. */
    isOld?: () => boolean
  ): Promise<D> {
    const wanted = `${fp}|${key}`
    const base = `${fp}|${under}`
    const engine = this.host.engine()
    await this.bringBack()
    if (!this.isThere(wanted)) {
      const isOpen = this.open?.base === base && this.isThere(this.open.wanted)
      this.host.setLoaded(null)
      this.dressedSinceClean += 1
      const whole = async (): Promise<D> => {
        await open(engine, xml)
        return dress(engine, isOld)
      }
      this.found = isOpen ? await dress(engine, isOld).catch(whole) : await whole()
      const isWhole = !isOld?.()
      this.open = { base, wanted: isWhole ? wanted : `${base}|half` }
      this.host.setLoaded(this.open.wanted)
      if (!isWhole) {
        return this.found as D
      }
    }
    const found = this.found as D
    if (serves && !serves(found)) {
      throw new Error('the engine did not read what was asked about')
    }
    return found
  }
}
