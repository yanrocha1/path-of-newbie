import type { LogEvent, OddLine } from './log-lines'
import { isoOf } from './log-events'
import { stampOf } from './log-overlap'
import type { Rebuilt } from './rebuilt'

export type TimeAtLevel = {
  readonly level: number
  /** Null when the app cannot tell since when: it is never shown as zero. */
  readonly ms: number | null
}

/** What is kept of when the person plays, only on this PC. */
export type PlayTime = {
  readonly version: 1
  /** When this was last true, in the clock of the PC. */
  readonly at: number
  /** The person had it all erased then: nothing from before is read out of the log again. */
  readonly from: string | null
  /** The first sign of the game on the last day it was played. */
  readonly today: string | null
  readonly levels: Readonly<Record<string, TimeAtLevel>>
}

export type PlayLook = {
  readonly now: Date
  readonly isOpen: boolean
  /** Until when the game is known to have been open: now, or its last word. */
  readonly until: number
  /** Played since the look before; null when that cannot be told. */
  readonly played: number | null
  /** The first line of today that was read. */
  readonly firstToday: string | null
  readonly rebuilt: Rebuilt | null
}

/** The clock of the PC may have been changed, or slept: longer than this in one go is not believed. */
export const LONGEST_MS = 3 * 60 * 60_000
/** Opening the game and signing in write one after the other. */
const ONE_OPENING_MS = 5 * 60_000

const timeOf = (at: string): number => Date.parse(isoOf(at) ?? '')
const believed = (ms: number): number | null => (ms >= 0 && ms <= LONGEST_MS ? ms : null)

/** What was played while the app was closed: from where it stopped looking, or from the only time the
 *  game was opened after that. */
export function missedTime(
  since: number,
  until: number,
  lines: readonly (LogEvent | OddLine)[]
): number | null {
  const openings = lines.filter(({ kind }) => kind === 'entered').map(({ at }) => timeOf(at))
  const [first] = openings
  if (first === undefined) {
    return believed(Math.max(0, until - since))
  }
  const isOnce = openings.at(-1)! - first <= ONE_OPENING_MS && lines[0]!.kind === 'entered'
  return isOnce ? believed(until - first) : null
}

/** Since the game itself told of the level, if it was not closed in between. */
function sinceLevel({ rebuilt, until }: PlayLook, from: string | null): number | null {
  const at = rebuilt?.owner?.levelAt
  return at && at >= (rebuilt.opened ?? '') && at >= (from ?? '')
    ? believed(until - timeOf(at))
    : null
}

export const playedOn = (rebuilt: Rebuilt | null) =>
  // After the game is opened the one shown is only supposed, until the game tells.
  rebuilt && (rebuilt.isToldNow || rebuilt.characters.length === 1)
    ? rebuilt.characters.find(({ key }) => key === rebuilt.current)
    : undefined

/** A clock set back leaves a beginning that is still to come. */
export const isOfToday = (at: string | null, now: Date): at is string =>
  at !== null && at.slice(0, 10) === stampOf(now).slice(0, 10) && at <= stampOf(now)

/** `loose`: played before the game told by which character. */
export function nextTime(
  kept: PlayTime,
  loose: number,
  look: PlayLook
): { readonly time: PlayTime; readonly loose: number } {
  const { played, now, isOpen, rebuilt } = look
  const today = isOfToday(kept.today, now)
    ? kept.today
    : (look.firstToday ?? (isOpen ? stampOf(now) : kept.today))
  const levels = played === null ? {} : kept.levels
  const waiting = played === null ? 0 : loose + played
  const time = { ...kept, at: now.getTime(), today, levels }
  const character = playedOn(rebuilt)
  if (!character || character.level === null) {
    return { time, loose: waiting }
  }
  const { key, level } = character
  const before = levels[key]
  const ms =
    before?.level === level
      ? before.ms === null
        ? null
        : before.ms + waiting
      : sinceLevel(look, kept.from)
  return { time: { ...time, levels: { ...levels, [key]: { level, ms } } }, loose: 0 }
}
