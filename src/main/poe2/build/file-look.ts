import type { FollowTrouble } from '../../../shared/poe2/followed-build'
import { warn } from './follow-file'
import { isStamp, type PatientReader } from './pob-file-stamp'

/** In milliseconds. A look is one question to the disk about one file, never its content. */
export const FOLLOW_PACE = {
  look: 2000,
  /** Without a change for this long, the saving is over. */
  settle: 600,
  /** Path of Building, or OneDrive, may take the file away for a moment to put another there. */
  gone: 3000,
  /** A file cut short may still be growing. */
  damaged: 5000,
  /** With the file away: it may come back. */
  away: 5000,
  /** OneDrive without a network, or a broken disk, may never answer. */
  answer: 10_000,
  read: 15_000
}
export type FollowPace = typeof FOLLOW_PACE

type LookParts = {
  readonly pace: FollowPace
  readonly disk: PatientReader
  /** The file to look at now; null while none is. */
  readonly place: () => string | null
  readonly inTurn: (task: () => Promise<void>) => Promise<void>
  /** `isStill`: it stood as it is for long enough to say that it is damaged. */
  readonly read: (stamp: string, isStill: boolean) => Promise<void>
  readonly say: (trouble: FollowTrouble) => void
  readonly hasTrouble: () => boolean
}

/** Looks at one file again and again, and has it read when a saving is over. */
export class FileLook {
  /** What the disk said last, and since when. */
  private last = { stamp: '', since: 0 }
  /** The saving that was already read. */
  done = ''
  private timer: ReturnType<typeof setTimeout> | null = null
  /** A look that began before another was asked for says nothing any more. */
  private round = 0

  constructor(private readonly parts: LookParts) {}

  forget(): void {
    this.last = { stamp: '', since: 0 }
    this.done = ''
  }

  wake(after: number): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.round += 1
    const { round, parts } = this
    const place = parts.place()
    if (place === null) {
      return
    }
    this.timer = setTimeout(() => {
      // Outside the turn: a disk that does not answer holds nobody back.
      void parts.disk.stamp(place).then((stamp) =>
        parts.inTurn(async () => {
          if (round === this.round) {
            // One look that failed must not be the last one.
            this.wake((await this.look(stamp).catch(warn)) ?? parts.pace.away)
          }
        })
      )
    }, after)
  }

  /** Answers how long to wait for the next one. Only after it does the next begin, so nothing piles
   *  up when the disk is slow. */
  private async look(stamp: string): Promise<number> {
    const { pace, say, read, hasTrouble } = this.parts
    const now = performance.now()
    if (stamp !== this.last.stamp) {
      this.last = { stamp, since: now }
    }
    const still = now - this.last.since
    if (!isStamp(stamp)) {
      this.done = ''
      if (still < pace.gone) {
        return Math.min(pace.settle, pace.gone)
      }
      say(stamp as FollowTrouble)
      return pace.away
    }
    if (stamp === this.done) {
      return pace.look
    }
    if (still < pace.settle) {
      return pace.settle
    }
    await read(stamp, still >= pace.damaged)
    return this.done === stamp ? pace.look : hasTrouble() ? pace.away : pace.settle
  }
}
