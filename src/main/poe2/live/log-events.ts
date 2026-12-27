import type { AreaLine } from './area-lines'
import type { LogEvent } from './log-lines'
import type { LiveOption, LiveState } from '../../../shared/poe2/live'
import type { LiveDoubt, Rebuilt, RebuiltCharacter } from './rebuilt'

/** The game writes its own clock, without saying where in the world it is. */
export function isoOf(at: string): string | null {
  const time = new Date(at.replaceAll('/', '-').replace(' ', 'T'))
  return Number.isNaN(time.getTime()) ? null : time.toISOString()
}

/** Opening the game and signing in write one after the other. */
const ONE_OPENING_MS = 5 * 60_000

function isSameOpening(last: LogEvent | undefined, next: LogEvent): boolean {
  if (last?.kind !== 'entered' || next.kind !== 'entered') {
    return false
  }
  const [from, to] = [last, next].map(({ at }) => Date.parse(isoOf(at) ?? ''))
  return !(to! - from! > ONE_OPENING_MS)
}

/** Several "it was opened" in a row say no more than one, unless the person played in between without
 *  a level or a point: from there on it may be another character. */
export function joined(before: readonly LogEvent[], next: readonly LogEvent[]): LogEvent[] {
  const events = [...before]
  for (const event of next) {
    if (!isSameOpening(events.at(-1), event)) {
      events.push(event)
    }
  }
  return events
}

/** Who only passed by the person is let go once the game is opened again. */
export function withoutStrangers(events: readonly LogEvent[], { people }: Rebuilt): LogEvent[] {
  const since = events.findLastIndex(({ kind }) => kind === 'entered')
  return events.filter((event, at) => event.kind !== 'level' || at > since || people.has(event.who))
}

/** Of the last visits all, as the person may still say whose they were. */
const LAST_AREAS = 200

export const areasToKeep = (areas: readonly AreaLine[], { usefulAreas }: Rebuilt): AreaLine[] =>
  areas.filter((one, at) => at >= areas.length - LAST_AREAS || usefulAreas.has(one))

export const optionOf = ({
  key,
  className,
  level,
  missing,
  taken
}: RebuiltCharacter): LiveOption => ({
  id: key,
  className,
  level,
  points: missing === 'beginning' ? null : taken.length
})

export const questionOf = ({ id, isSwitch, options }: LiveDoubt): LiveState['question'] => ({
  id,
  isSwitch,
  options: options.map(({ key, ...rest }) => ({ id: key, ...rest }))
})
