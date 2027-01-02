import { GAVE_WAY, type Patience } from './pob-engine-loan'
import type { PhaseReadingsHost } from './pob-engine-phase-readings'

/** Who copied one item is about to copy another: what can wait comes after that. */
const QUIET_MS = 4_000
/** Of what they still look at, unless they copy one after the other: they read the answer first, and what
 *  is added to it has to come while they do. */
const SOON_MS = 1_000
/** What an item interrupted waits for longer each time: with one copied every few seconds it would only
 *  begin, take the person out of the engine and stop. */
const MOST_QUIET_MS = 16_000
/** And no longer than this once somebody waits for it. */
const MOST_WAIT_MS = 20_000
/** Who hurries asks for it right away: what is asked later is of nobody who waits. */
const ASKED_WITH_HURRY_MS = 5_000
const LOOK_EVERY_MS = 250
/** A search asks many things, one right after the other: what can wait does not go in between. */
const NEXT_ASKED_MS = 500

/** Who waits for the engine, and when what can wait may have it. */
export class EngineCalm {
  /** How many copied items wait, and when the last one was answered. */
  private awaited = 0
  private answeredAt = -Infinity
  private hurriedAt = -Infinity
  /** The same of what the screens ask for. */
  private asked = 0
  private servedAt = -Infinity
  /** Somebody new waits to be put in the engine. */
  arriving = 0

  isItemWaiting(): boolean {
    return this.awaited > 0
  }

  async whileItemWaits<T>(work: () => Promise<T>): Promise<T> {
    this.awaited += 1
    try {
      return await work()
    } finally {
      this.awaited -= 1
      this.answeredAt = performance.now()
    }
  }

  /** Somebody waits for this, so what can wait gives way to it. */
  async whileAsked<T>(work: () => Promise<T>): Promise<T> {
    this.asked += 1
    try {
      return await work()
    } finally {
      this.asked -= 1
      this.servedAt = performance.now()
    }
  }

  /** Somebody waits for what was put aside, or is about to ask for it. */
  hurry(): void {
    this.answeredAt = -Infinity
    this.servedAt = -Infinity
    this.hurriedAt = performance.now()
  }

  /** Does it once nobody copies, and again from the start each time it gave way. `isShown`: somebody
   *  looks at it, so only a copied item goes before it. */
  async aside<T>(
    work: (isAwaited: () => boolean) => Promise<T | typeof GAVE_WAY>,
    patience?: Patience,
    isShown = false
  ): Promise<T> {
    const askedAt = performance.now()
    const last = (): number =>
      askedAt <= this.hurriedAt + ASKED_WITH_HURRY_MS ? this.hurriedAt + MOST_WAIT_MS : Infinity
    const first = patience && !patience.isInARow ? SOON_MS : QUIET_MS
    for (let calm = first; ; calm = Math.min(Math.max(calm * 2, QUIET_MS), MOST_QUIET_MS)) {
      await this.quiet(calm, last, isShown, patience)
      const done = await work(() => this.isWaitedFor(isShown) && performance.now() < last())
      if (done !== GAVE_WAY) {
        return done as T
      }
    }
  }

  private waited = 0

  /** For a search about another build: who copies an item would find that one loaded each time. How long
   *  its turns waited is no time of the search. */
  quietHost<H extends Pick<PhaseReadingsHost, 'inTurn'>>(host: H): H & { clock: () => number } {
    return {
      ...host,
      inTurn: (task) => this.whenQuiet(host.inTurn, task),
      clock: () => performance.now() - this.waited
    }
  }

  /** A turn that begins only when nobody copied an item for some seconds. */
  private async whenQuiet<T>(
    inTurn: PhaseReadingsHost['inTurn'],
    task: () => Promise<T>
  ): Promise<T> {
    for (;;) {
      const from = performance.now()
      await this.quiet(QUIET_MS, () => Infinity, true)
      this.waited += performance.now() - from
      // An item may have come while this waited for its turn.
      const done = await inTurn(async () =>
        !this.isItemWaiting() && performance.now() >= this.answeredAt + QUIET_MS
          ? { value: await task() }
          : null
      )
      if (done) {
        return done.value
      }
    }
  }

  private isWaitedFor(isShown: boolean): boolean {
    return this.awaited > 0 || (!isShown && (this.asked > 0 || this.arriving > 0))
  }

  private async quiet(
    calm: number,
    last: () => number,
    isShown: boolean,
    patience?: Patience
  ): Promise<void> {
    for (;;) {
      patience?.signal.throwIfAborted()
      const now = performance.now()
      // Not every answer comes from the engine.
      const answeredAt = Math.max(this.answeredAt, patience?.since ?? -Infinity)
      const servedAt = isShown ? -Infinity : this.servedAt
      const free = this.isWaitedFor(isShown)
        ? Infinity
        : Math.max(answeredAt + calm, servedAt + NEXT_ASKED_MS)
      const until = Math.min(free, last())
      if (now >= until) {
        return
      }
      await new Promise((resolve) => setTimeout(resolve, Math.min(until - now, LOOK_EVERY_MS)))
    }
  }
}
