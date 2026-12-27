import { stat } from 'node:fs/promises'

const MINUTE_MS = 60_000
/** While there is no log at all: the game may be opened for the first time at any moment. */
const FIND_EVERY_MS = 15_000
/** With the game open its log was never silent for six minutes; twice that is no longer a pause. */
const SILENCE_MS = 12 * MINUTE_MS
/** The computer slept: what came before that says nothing of now. */
const SLEPT_MS = 30_000
/** Even one that looks the same is opened from time to time. */
const REREAD_MS = 30_000

type Outside = {
  readonly mayRead: (log: string) => boolean
  readonly findLog: () => Promise<string | null>
  /** Whether the game is open on this PC; null when that cannot be known. */
  readonly isGameOpen: () => Promise<boolean | null>
  /** Milliseconds that never go back, whatever happens to the clock of the PC. */
  readonly now: () => number
}

const writtenAt = async (log: string): Promise<number> => {
  const stats = await stat(log).catch(() => null)
  return stats?.isFile() ? stats.mtimeMs : -Infinity
}

/** Which log to read, whether it has something new, and whether the game stopped writing in it. */
export class LogWatch {
  private lookedForAt: number | null = null
  private askedAt: number | null = null
  private isOpen: boolean | null = null
  private openSince: number | null = null
  private lookedAt: number | null = null
  private changedAt = 0
  private readAt = 0
  private seen: { log: string; size: number; mtimeMs: number } | null = null
  /** When the person chose the folder: only a game played after that takes its place. */
  private chosenAt: number | null = null

  constructor(private readonly outside: Outside) {}

  begin(isChosen: boolean): void {
    this.lookedForAt = null
    this.seen = null
    this.changedAt = this.outside.now()
    this.chosenAt = isChosen ? Date.now() : null
  }

  /** The one known from before, unless it is gone or the game now writes in another. */
  async logFrom(known: string | null): Promise<string | null> {
    const now = this.outside.now()
    if (this.lookedAt !== null && now - this.lookedAt > SLEPT_MS) {
      this.changedAt = now
      this.openSince = null
    }
    this.lookedAt = now
    const at = known && this.outside.mayRead(known) ? await writtenAt(known) : -Infinity
    const isThere = at !== -Infinity
    if (!(await this.isTimeToFind(isThere, now))) {
      return isThere ? known : null
    }
    this.lookedForAt = now
    if (!isThere) {
      return this.outside.findLog()
    }
    const other = await this.outside.findLog().catch(() => null)
    const isNewer =
      other !== null &&
      other !== known &&
      (await writtenAt(other)) > Math.max(at + MINUTE_MS, this.chosenAt ?? 0)
    return isNewer ? other : known
  }

  private async isTimeToFind(isThere: boolean, now: number): Promise<boolean> {
    if (this.lookedForAt === null) {
      return true
    }
    if (!isThere) {
      return now - this.lookedForAt >= FIND_EVERY_MS
    }
    // Looking on every disk is only worth it while this one is silent and the game may be open.
    return (
      now - this.changedAt >= MINUTE_MS &&
      now - this.lookedForAt >= MINUTE_MS &&
      (await this.isGameOpen(now)) !== false
    )
  }

  private async isGameOpen(now: number): Promise<boolean | null> {
    if (this.askedAt === null || now - this.askedAt >= MINUTE_MS) {
      this.askedAt = now
      this.isOpen = await this.outside.isGameOpen().catch(() => null)
      this.openSince = this.isOpen ? (this.openSince ?? now) : null
    }
    return this.isOpen
  }

  /** What the file is like when there may be something new in it; null when it is as it was. */
  async news(log: string, isAsked = false): Promise<{ readonly wasRead: () => void } | null> {
    const { size, mtimeMs } = await stat(log)
    const now = this.outside.now()
    const { seen } = this
    const isSame = seen?.log === log && seen.size === size && seen.mtimeMs === mtimeMs
    if (isSame && !isAsked && now - this.readAt < REREAD_MS) {
      return null
    }
    return {
      wasRead: () => {
        this.readAt = now
        if (!isSame) {
          this.seen = { log, size, mtimeMs }
          this.changedAt = now
        }
      }
    }
  }

  /** There is no log to read, and there should be one: the game has been open for longer than it takes to
   *  look for it again. Also when nobody can tell whether it is open. */
  async shouldBeThere(): Promise<boolean> {
    const now = this.outside.now()
    const isOpen = await this.isGameOpen(now)
    return (
      isOpen === null ||
      (isOpen && this.openSince !== null && now - this.openSince >= 2 * FIND_EVERY_MS)
    )
  }

  /** Whether the game is open now, and when it last wrote. What it writes says so by itself; where the
   *  open programs cannot be known, only that does. */
  async playing(
    log: string | null
  ): Promise<{ isOpen: boolean; writtenAt: number | null; tick: number }> {
    const at = log && this.outside.mayRead(log) ? await writtenAt(log) : -Infinity
    const tick = this.outside.now()
    const isWriting = Math.abs(Date.now() - at) < MINUTE_MS
    const isOpen = isWriting || (await this.isGameOpen(tick)) === true
    return { isOpen, writtenAt: at === -Infinity ? null : at, tick }
  }

  /** The game is open and its log says nothing for longer than it ever did. */
  async isSilent(): Promise<boolean> {
    const now = this.outside.now()
    return (
      now - this.changedAt >= MINUTE_MS &&
      (await this.isGameOpen(now)) === true &&
      now - this.changedAt >= SILENCE_MS &&
      now - (this.openSince ?? now) >= SILENCE_MS
    )
  }
}
