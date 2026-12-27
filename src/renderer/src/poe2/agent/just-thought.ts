/** The same answer's start, as told while it runs and once it ended, may differ by the two clocks. */
const SAME_ANSWER_MS = 2000

let thoughtSince: number | null = null

/** The face stopped thinking about the answer that began then. */
export function stoppedThinking(startedAt: number | null): void {
  thoughtSince = startedAt ?? thoughtSince
}

/** Whether the answer that began then is the one just thought about; true only once. Those that were
 *  already there when a conversation opens are not. */
export function justThought(startedAt: number | null): boolean {
  const is =
    startedAt !== null &&
    thoughtSince !== null &&
    Math.abs(startedAt - thoughtSince) < SAME_ANSWER_MS
  if (is) {
    thoughtSince = null
  }
  return is
}

let ranOutAt = 0

/** The plan ran out, as the answer under the face says. */
export function toldLimit(): void {
  ranOutAt = Date.now()
}

/** How the answer that began then ended, for its face; null when it is an old one. */
export function endedAs(from: {
  well: number | null
  badly: number | null
}): 'well' | 'wrong' | 'limit' | null {
  if (justThought(from.well)) {
    return 'well'
  }
  return !justThought(from.badly)
    ? null
    : Date.now() - ranOutAt < SAME_ANSWER_MS
      ? 'limit'
      : 'wrong'
}

let metAt = 0

/** The person has just finished the first steps, and the agent's face is there to say hello. */
export function meetAgent(): void {
  metAt = Date.now()
}

export function justMet(): 'hello' | null {
  const is = Date.now() - metAt < SAME_ANSWER_MS
  metAt = 0
  return is ? 'hello' : null
}
