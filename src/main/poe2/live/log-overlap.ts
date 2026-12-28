import type { LogEvent } from './log-lines'

export const keyOf = (event: LogEvent): string => JSON.stringify(Object.entries(event).sort())

/** The game's clock as it writes it. */
export function stampOf(time: Date): string {
  const two = (part: number): string => String(part).padStart(2, '0')
  const day = [time.getFullYear(), two(time.getMonth() + 1), two(time.getDate())].join('/')
  return `${day} ${[time.getHours(), time.getMinutes(), time.getSeconds()].map(two).join(':')}`
}

/** What a file read from its beginning says that is not known yet. A copy goes on after the last line
 *  both have. Without one, the same log was begun again and all of it is new, whatever the clock says;
 *  the log of another folder is only told from where the known one ended. */
export function notKnown<Line extends LogEvent>(
  known: readonly Line[],
  found: readonly Line[],
  { isSameLog, now }: { readonly isSameLog: boolean; readonly now: string }
): readonly Line[] {
  const keys = new Set(known.filter(({ kind }) => kind !== 'entered').map(keyOf))
  const shared = found.findLastIndex((event) => keys.has(keyOf(event)))
  if (shared !== -1 || isSameLog) {
    return found.slice(shared + 1)
  }
  // Lines from later than now were written before the clock was put back.
  const last = known.findLast(({ at }) => at <= now)?.at ?? ''
  return found.filter(({ at }) => at > last)
}
