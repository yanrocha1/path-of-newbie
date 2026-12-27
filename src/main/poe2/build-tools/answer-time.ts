import { ToolRefused } from './tool-refused'

/** The AI programs wait half a minute for a tool, some of them no more. */
export const MOST_TIME_MS = 25_000
/** With the time over, the options already calculated still have this part of it to be answered. */
export const LAST_WORDS = 0.1

const LONG_MS = 60_000
const TOO_LONG_MS = 120_000

/** How long one answer may go on calculating: each calculation is short, but an AI that never finds its
 *  answer good enough leaves the player waiting for as long as it likes. */
export class AnswerTime {
  /** Each conversation, by when the answer under way first calculated. */
  private readonly since = new Map<string, number>()

  constructor(private readonly now: () => number = Date.now) {}

  /** The player said something new, or the answer ended. */
  restart(sessionId: string): void {
    this.since.delete(sessionId)
  }

  private spent(sessionId: string): number {
    const now = this.now()
    const since = this.since.get(sessionId) ?? now
    this.since.set(sessionId, since)
    return now - since
  }

  check(sessionId: string): void {
    if (this.spent(sessionId) > TOO_LONG_MS) {
      throw new ToolRefused(
        'You have been calculating for two minutes and the player is still waiting. Answer now with what you already have, and ask whether they want you to go on.'
      )
    }
  }

  /** What goes with the numbers when the player has already waited long. */
  hurry(sessionId: string): string[] {
    return this.spent(sessionId) > LONG_MS
      ? ['The player has been waiting for more than a minute: answer now, with the best you found.']
      : []
  }
}
