import { createHash } from 'node:crypto'
import { withAreas, type AreaLine } from './area-lines'
import type { LiveMemory } from './live-memory'
import { joined } from './log-events'
import { readLogLines, type DeathLine, type LogEvent, type OddLine } from './log-lines'
import { notKnown, stampOf } from './log-overlap'
import { beginningOfLog, gainsIn, gainsUntil, withGains, type GainLine } from './set-gains'
import { readNextLines, type LogPlace } from './log-tail'
import type { PassivePoints } from './passive-points'

const NONE: readonly AreaLine[] = []

type Read = {
  /** All that is known now, or null when nothing came. */
  readonly events: readonly LogEvent[] | null
  readonly heard: readonly (LogEvent | OddLine)[]
  /** Never among the events, which are kept. */
  readonly deaths: readonly DeathLine[]
  /** All known now; the same list when none came. */
  readonly areas: readonly AreaLine[]
  /** The same of the points of the campaign for the sets of weapons. */
  readonly gains: readonly GainLine[]
  readonly place: LogPlace | null
}

/** Whether the file must know of it. After a death too, or the app, opened again, would read as news one
 *  the person already answered. */
export const isToKeep = (read: Read, kept: LiveMemory, log: string): boolean =>
  read.events !== null ||
  read.deaths.length > 0 ||
  read.areas !== (kept.areas ?? NONE) ||
  read.gains !== kept.gains ||
  log !== kept.log ||
  (kept.place === null && read.place !== null)

const openedIn = (events: readonly LogEvent[]): readonly string[] =>
  events.filter(({ kind }) => kind === 'entered').map(({ at }) => at)

/** Everything written since the last time. Null when it was stopped in the middle. */
export async function readNewEvents(
  kept: LiveMemory,
  log: string,
  known: PassivePoints,
  isWanted: () => boolean
): Promise<Read | null> {
  const whoIs = (name: string): string =>
    createHash('sha256').update(`${kept.salt}${name}`).digest('hex').slice(0, 12)
  const isPoint = (id: string): boolean => known.byLogId.has(id)
  // A place in no file: another folder was chosen.
  let isSameLog = kept.place !== null && log === kept.log
  let isFromStart = kept.place === null
  let { place } = kept
  let events: readonly LogEvent[] = kept.events
  let found: LogEvent[] = []
  let heard: (LogEvent | OddLine)[] = []
  const deaths: DeathLine[] = []
  const areas: AreaLine[] = []
  const opened: string[] = []
  const gains: GainLine[] = []
  const settle = (): void => {
    const now = stampOf(new Date())
    events = joined(events, isFromStart ? notKnown(events, found, { isSameLog, now }) : found)
    found = []
  }
  for (;;) {
    if (!isWanted()) {
      return null
    }
    const piece = await readNextLines(log, place)
    if (!piece) {
      break
    }
    if (piece.isNewFile) {
      settle()
      isSameLog = isFromStart ? true : isSameLog
      isFromStart = true
    }
    if (piece.isNewFile || place === null) {
      gains.push(...beginningOfLog(piece.text))
    }
    gains.push(...gainsIn(piece.text))
    place = piece.place
    const lines: (LogEvent | OddLine)[] = []
    for (const line of readLogLines(piece.text, whoIs, isPoint)) {
      if (line.kind === 'death') {
        deaths.push(line)
      } else if (line.kind === 'area') {
        const { at, act, level } = line
        areas.push({ at, act, level })
      } else {
        if (line.kind === 'entered') {
          opened.push(line.at)
        }
        lines.push(line)
      }
    }
    heard = [...heard, ...lines]
    found = joined(
      found,
      lines.flatMap((line) =>
        line.kind === 'odd' || (line.kind === 'point' && !isPoint(line.id)) ? [] : [line]
      )
    )
  }
  settle()
  const isUnread = !kept.gains && kept.place !== null && log === kept.log
  const before = isUnread ? await gainsUntil(log, kept.place, isWanted) : []
  if (!before) {
    return null
  }
  const isMore = events.length > kept.events.length
  return {
    events: isMore ? events : null,
    heard,
    deaths,
    areas: withAreas(kept.areas ?? NONE, areas, [...openedIn(kept.events), ...opened]),
    gains: withGains(kept.gains ?? [], [...before, ...gains]),
    place
  }
}
