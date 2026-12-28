import type { DeathLine } from './log-lines'
import { isoOf } from './log-events'
import type { LogNote } from './log-notes'
import { LONGEST_MS } from './play-time'
import type { Rebuilt } from './rebuilt'

/** One map, however many times the person came back to it by the portal. */
export type MapRun = {
  /** The place, its level and its seed: the same for the same map. */
  readonly id: string
  readonly level: number
  /** The character; null while the game did not tell which one is played. */
  readonly of: string | null
  /** When they were last there, by the game's clock. */
  readonly at: string
  /** Only inside of it. Null when that cannot be told. */
  readonly ms: number | null
  /** Null when it is not known which of those who died is the person. */
  readonly deaths: number | null
}

export type MapsKept = {
  readonly version: 1
  /** When they last changed places: all before it was counted already. Never when they died. */
  readonly upTo: string | null
  /** The map they are in, since when, and the deaths it had by then. */
  readonly inside: {
    readonly id: string
    readonly since: string
    readonly deaths: number | null
  } | null
  /** The last one at the end. */
  readonly runs: readonly MapRun[]
}

export const NO_MAPS_KEPT: MapsKept = { version: 1, upTo: null, inside: null, runs: [] }
export const MOST_RUNS = 30

/** Not a camp of a merchant, nor the way to another league: nobody fights there. */
const isMap = (code: string): boolean =>
  /^Map[A-Z_]/.test(code) && !/^Map(?:UniqueMerchant|_HildaCampsite|LeaguePortal)/.test(code)

/** While the person is being asked which one it is, nobody said it. */
export const isToldWho = ({ isToldNow, doubt }: Rebuilt): boolean =>
  isToldNow && doubt?.about !== 'characters'

/** The names of all the characters of the person, or null when one that may be played has none known. */
function mineOf(now: Rebuilt): ReadonlySet<string> | null {
  const { owners, characters, owner } = now
  const isSure = isToldWho(now) ? owner?.isSure === true : owners.size === characters.length
  return isSure && owners.size > 0 ? new Set(owners.values()) : null
}

/** Whose a map with nobody is; undefined when nobody can ever say. */
function whoseIs({ at }: MapRun, now: Rebuilt): string | null | undefined {
  const { characters, current, opened } = now
  if (characters.length === 1) {
    return characters[0]!.key
  }
  return at < (opened ?? '') ? undefined : isToldWho(now) ? current : null
}

const between = (from: string, to: string | null): number | null => {
  const ms = Date.parse(isoOf(to ?? '') ?? '') - Date.parse(isoOf(from) ?? '')
  return ms >= 0 && ms <= LONGEST_MS ? ms : null
}

export function nextMaps(
  kept: MapsKept,
  lines: readonly (LogNote | DeathLine)[],
  rebuilt: Rebuilt | null
): MapsKept {
  const mine = rebuilt && mineOf(rebuilt)
  const runs = new Map(kept.runs.map((run) => [run.id, run]))
  let { inside, upTo } = kept
  const leave = (at: string | null): void => {
    const run = runs.get(inside?.id ?? '')
    if (inside && run) {
      const spent = between(inside.since, at)
      runs.set(run.id, {
        ...run,
        at: at ?? run.at,
        ms: run.ms === null || spent === null ? null : run.ms + spent,
        deaths: mine ? run.deaths : null
      })
    }
    inside = null
  }
  const inTime = lines
    .filter(({ at }) => at >= (kept.upTo ?? ''))
    .toSorted((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  for (const line of inTime) {
    if ('kind' in line) {
      const run = runs.get(inside?.id ?? '')
      if (run?.deaths != null && mine?.has(line.who)) {
        runs.set(run.id, { ...run, deaths: run.deaths + 1 })
      }
      continue
    }
    upTo = line.at
    if (line.is === 'launched') {
      leave(line.before)
    } else if (line.is === 'opened') {
      leave(line.at)
    } else if (line.is === 'place') {
      const { at, level } = line
      const id = `${line.code} ${level} ${line.seed}`
      // The log is read again from its beginning: the deaths since then come again too.
      const again = inside?.id === id && inside.since === at ? inside : null
      leave(at)
      if (isMap(line.code)) {
        const known = runs.get(id) ?? { id, level, of: null, ms: 0, deaths: 0 }
        const run = again ? { ...known, deaths: again.deaths } : known
        // The last one stays at the end.
        runs.delete(id)
        runs.set(id, { ...run, at })
        inside = { id, since: at, deaths: run.deaths }
      }
    }
  }
  const told = [...runs.values()].flatMap((run) => {
    const of = run.of ?? (rebuilt ? whoseIs(run, rebuilt) : null)
    return of === undefined ? [] : [{ ...run, of }]
  })
  return { version: 1, upTo, inside, runs: told.slice(-MOST_RUNS) }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
const isText = (value: unknown): boolean => typeof value === 'string'
const isCount = (value: unknown): boolean => Number.isSafeInteger(value) && Number(value) >= 0

export function readMaps(text: string): MapsKept {
  const saved: unknown = JSON.parse(text)
  const isRun = (run: unknown): boolean =>
    isRecord(run) &&
    isText(run.id) &&
    isCount(run.level) &&
    (run.of === null || isText(run.of)) &&
    isText(run.at) &&
    (run.ms === null || isCount(run.ms)) &&
    (run.deaths === null || isCount(run.deaths))
  const isWhole =
    isRecord(saved) &&
    saved.version === 1 &&
    (saved.upTo === null || isText(saved.upTo)) &&
    (saved.inside === null ||
      (isRecord(saved.inside) &&
        isText(saved.inside.id) &&
        isText(saved.inside.since) &&
        (saved.inside.deaths === null || isCount(saved.inside.deaths)))) &&
    Array.isArray(saved.runs) &&
    saved.runs.every(isRun)
  return isWhole ? (saved as MapsKept) : NO_MAPS_KEPT
}
