import type { DeathLine } from './log-lines'
import { stampOf } from './log-overlap'
import type { Rebuilt } from './rebuilt'

/** One read later than this, as when the app was closed, is no news. */
const RECENT_MS = 30 * 60_000
/** Beyond this it is not the game that is ahead, but the clock that was set back. */
const AHEAD_MS = 60_000

const isRecent = (at: string, now: Date): boolean =>
  at >= stampOf(new Date(now.getTime() - RECENT_MS)) &&
  at <= stampOf(new Date(now.getTime() + AHEAD_MS))

/** The last time the character in play died, and of nobody else. Only in memory: no file has it. */
export class OwnDeath {
  private last: { readonly at: string; readonly of: string } | null = null

  hear(lines: readonly DeathLine[], { owner, current }: Rebuilt, now = new Date()): void {
    const mine = owner?.isSure ? owner.who : null
    const own = lines.findLast(({ at, who }) => who === mine && isRecent(at, now))
    if (own && current !== null) {
      this.last = { at: own.at, of: current }
    }
  }

  /** Until another character is played, the game is opened again, or it is no news any more. */
  part(rebuilt: Rebuilt | null, now = new Date()): { readonly death?: string } {
    const { last } = this
    return last &&
      rebuilt?.current === last.of &&
      (rebuilt.opened ?? '') <= last.at &&
      isRecent(last.at, now)
      ? { death: last.at }
      : {}
  }

  forget(): void {
    this.last = null
  }
}
