import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { putInPlace, readText } from '../saved-data/held-files'

const FILE = 'poe2-trade-limits.json'
const SECOND = 1000
const HOUR = 60 * 60 * SECOND

/** Who wants the answer: the person, who copied it or pressed a button and is waiting, or what the app does
 *  for them by itself. */
export type AskedBy = 'person' | 'app'
/** Of what the site allows, the app uses at most this much, for the person may be on the site too. */
const SHARE: Record<AskedBy, number> = { person: 0.8, app: 0.6 }
/** And always leaves these: a short window is so small that a share of it is less than one search. */
const LEFT_FREE = 2
const mostFor = (most: number, share: number): number =>
  Math.max(1, Math.min(most - LEFT_FREE, Math.floor(most * share)))
/** Said nothing of how long, or nothing that can be read. */
const UNTOLD_MS = 10 * 60 * SECOND
const ROOM = 1.1
const ROOM_MS = 5 * SECOND
/** Anything further ahead is a clock that was wrong. */
const FURTHEST_MS = 7 * 24 * HOUR

/** After a window ends, for the answer that took long and for a clock that is not the site's. */
const SLACK_MS = 5 * SECOND
/** From this much of its share on, the questions are spread over what is left of the window. */
const SPREAD_FROM: Record<AskedBy, number> = { person: 0.6, app: 0.5 }
/** Of what the site allows, how much may be in use for one question that is only to hear the count: over
 *  any share, or a person who used all of theirs would wait for what is long free. */
const SHARE_TO_HEAR = 0.9
/** Kept of the questions while the site did not say how long it counts them. */
const UNTOLD_WINDOW_MS = 24 * HOUR
const MOST_KEPT = 2000
/** The two clocks never agree to the millisecond. */
const SAME_CLOCK_MS = 2 * SECOND

/** So many questions in so many seconds. */
type Allowed = { readonly most: number; readonly seconds: number }

/** What one of the two questions used of the site's limits. Only times and counts. */
export type Used = {
  /** When the app asked, in ms, the oldest first. */
  readonly own: readonly number[]
  /** The latest that each one the app did not ask can have been, the oldest first. */
  readonly others: readonly number[]
  readonly allowed: readonly Allowed[]
  /** When the site last said its count. */
  readonly saidAt: number | null
  /** The clock may have been changed with the app closed: only the site knows what is used. */
  readonly isUnsure: boolean
}

export const NOTHING_USED: Used = {
  own: [],
  others: [],
  allowed: [],
  saidAt: null,
  isUnsure: false
}

/** The clock of the PC, which anyone may change, and the one that only counts since it was turned on. */
export type Clocks = { readonly at: number; readonly up: number }

/** What has to be known to not ask too much, from one copy to the next and after the app is closed. It
 *  has only times and counts: nothing of what was looked for. */
export type TradeLimits = {
  /** The site asked to wait, or two questions would be too close: until when, in ms. */
  readonly search: number
  readonly read: number
  /** The site refused: nothing is asked until then. */
  readonly stoppedUntil: number
  /** The league the site did not know, when that is why. */
  readonly unknownLeague: string | null
  readonly used: { readonly search: Used; readonly read: Used }
  /** What the clocks said when this was true. */
  readonly seen: Clocks | null
}

export const NO_LIMITS: TradeLimits = {
  search: 0,
  read: 0,
  stoppedUntil: 0,
  unknownLeague: null,
  used: { search: NOTHING_USED, read: NOTHING_USED },
  seen: null
}

/** With room, and never so far that the next start would take it for a wrong clock and forget it. */
const ahead = (now: number, ms: number): number => now + Math.min(ms * ROOM + ROOM_MS, FURTHEST_MS)

/** How long the site asked to wait, in seconds or as a date. */
export function askedToWait(headers: Headers, now: number): number {
  const said = headers.get('retry-after')?.trim() ?? ''
  const ms = /^\d+$/.test(said) ? Number(said) * SECOND : Date.parse(said) - now
  return ahead(now, ms > 0 ? ms : UNTOLD_MS)
}

type Window = { readonly hits: number; readonly seconds: number; readonly held: number }

/** "5:10:60,15:60:300" is five in ten seconds, or a minute out. */
const windowsOf = (header: string | null): readonly Window[] =>
  (header ?? '').split(',').flatMap((part) => {
    const [hits, seconds, held] = part.split(':').map(Number)
    return [hits, seconds, held].every((one) => Number.isFinite(one) && one! >= 0)
      ? [{ hits: hits!, seconds: seconds!, held: held! }]
      : []
  })

type Said = Allowed & { readonly hits: number; readonly held: number }

/** What the site says of its limits and of how much of them this connection already used. */
function saidOf(headers: Headers): readonly Said[] {
  const rules = (headers.get('x-rate-limit-rules') ?? '')
    .split(',')
    .map((rule) => rule.trim())
    .filter((rule) => /^[\w-]{1,40}$/.test(rule))
  return rules.flatMap((rule) => {
    const states = windowsOf(headers.get(`x-rate-limit-${rule}-state`))
    return windowsOf(headers.get(`x-rate-limit-${rule}`)).map(({ hits: most, seconds }) => {
      const state = states.find((one) => one.seconds === seconds)
      return { most, seconds, hits: state?.hits ?? 0, held: state?.held ?? 0 }
    })
  })
}

/** Until when the site says it answers nothing, or `now`. */
export const heldUntil = (headers: Headers, now: number): number =>
  Math.max(now, ...saidOf(headers).map(({ held }) => (held > 0 ? ahead(now, held * SECOND) : now)))

const lengthOf = ({ seconds }: Allowed): number => seconds * SECOND + SLACK_MS

/** With one more question of the app, at `now`. */
export function withOne(used: Used, now: number): Used {
  const longest = Math.max(0, ...used.allowed.map(lengthOf)) || UNTOLD_WINDOW_MS
  const own = [...used.own.filter((at) => at > now - longest), now]
  return { ...used, own: own.slice(-MOST_KEPT) }
}

/** The one just asked counts from its answer: the site cannot have counted it later than that. */
export const answeredAt = (used: Used, now: number): Used => ({
  ...used,
  own: [...used.own.slice(0, -1), now]
})

/** What the site counted beyond the app's own questions was asked by somebody else on this connection.
 *  When is not said, so each is taken for as late as it can have been: a window that counts it and the
 *  shorter one that does not say that much, and so does what was already known of the older ones. */
export function heard(used: Used, headers: Headers, now: number): Used {
  const said = saidOf(headers).toSorted((one, other) => one.seconds - other.seconds)
  if (said.length === 0) {
    return used
  }
  const { own, saidAt } = used
  const since = used.isUnsure || saidAt === null ? Infinity : now - saidAt
  const known = used.others.toReversed()
  /** The latest first. */
  const others: { readonly latest: number; readonly earliest: number }[] = []
  let shorter = 0
  let mostNew = Infinity
  for (const { seconds, hits } of said) {
    const from = now - seconds * SECOND
    const ofApp = own.filter((at) => at > from).length
    while (others.length < Math.min(hits - ofApp, MOST_KEPT)) {
      others.push({ latest: now - shorter * SECOND, earliest: from })
    }
    shorter = seconds
    if (mostNew === Infinity && seconds * SECOND >= since) {
      mostNew = others.length
    }
  }
  return {
    own,
    others: others
      .map(({ latest, earliest }, at) =>
        Math.max(earliest, Math.min(latest, known[at - mostNew] ?? latest))
      )
      .toSorted((one, other) => one - other),
    allowed: said.map(({ most, seconds }) => ({ most, seconds })),
    saidAt: now,
    isUnsure: false
  }
}

/** When there is room for one more in every window: as soon as enough of the oldest left it. */
export function roomAt(
  { own, others, allowed, isUnsure }: Used,
  now: number,
  by: AskedBy = 'app'
): number {
  const share = isUnsure ? SHARE_TO_HEAR : SHARE[by]
  const all = [...own, ...others].toSorted((one, other) => one - other)
  return Math.max(
    now,
    ...allowed.map((one) => {
      const inside = all.filter((at) => at + lengthOf(one) > now)
      const over = inside.length - mostFor(one.most, share)
      return over >= 0 ? inside[over]! + lengthOf(one) : now
    })
  )
}

/** When it is time for one more. With much of the share of a window in use, what is left of it is spread
 *  until the oldest leaves, so the app gets slower instead of going silent. */
export function freeFrom(used: Used, now: number, by: AskedBy = 'app'): number {
  const all = [...used.own, ...used.others].toSorted((one, other) => one - other)
  const spread = used.isUnsure
    ? []
    : used.allowed.map((one) => {
        const inside = all.filter((at) => at + lengthOf(one) > now)
        const left = mostFor(one.most, SHARE[by]) - inside.length
        if (left <= 0 || inside.length < (left + inside.length) * SPREAD_FROM[by]) {
          return now
        }
        const last = inside.at(-1)!
        return last + (inside[0]! + lengthOf(one) - last) / (left + 1)
      })
  return Math.ceil(Math.max(roomAt(used, now, by), ...spread))
}

const moved = (used: Used, by: number): Used => ({
  ...used,
  own: used.own.map((at) => at + by),
  others: used.others.map((at) => at + by),
  saidAt: used.saidAt === null ? null : used.saidAt + by
})

/** The same times by the clock as it is now, when it was changed since they were kept. With the app closed
 *  it cannot be told from a night with the PC off: then the least that can have passed is what counts, and
 *  the next answer of the site says what is used. */
export function byTheClock(limits: TradeLimits, clocks: Clocks, wasClosed: boolean): TradeLimits {
  const { seen } = limits
  if (!seen) {
    return { ...limits, seen: clocks }
  }
  const wasTurnedOff = clocks.up < seen.up
  const passed = wasTurnedOff ? clocks.up : clocks.up - seen.up
  const by = clocks.at - seen.at - passed
  if (Math.abs(by) <= SAME_CLOCK_MS) {
    return { ...limits, seen: clocks }
  }
  const isUnsure = wasClosed && (by > 0 || wasTurnedOff)
  const usedOf = (used: Used): Used => {
    const now = moved(used, by)
    return isUnsure
      ? {
          ...now,
          own: [],
          others: [...now.own, ...now.others].toSorted((one, other) => one - other),
          isUnsure: true
        }
      : now
  }
  const later = (until: number): number => (until === 0 ? 0 : until + by)
  return {
    ...limits,
    search: later(limits.search),
    read: later(limits.read),
    // Hours of the app's own choice: a PC turned off each night would never see the end of them.
    stoppedUntil: wasTurnedOff && by > 0 ? limits.stoppedUntil : later(limits.stoppedUntil),
    used: { search: usedOf(limits.used.search), read: usedOf(limits.used.read) },
    seen: clocks
  }
}

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null
const recordOf = (raw: unknown): Record<string, unknown> => (isRecord(raw) ? raw : {})
const isTime = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw)

function readUsed(raw: unknown, now: number): Used {
  const { own, others, allowed, saidAt, isUnsure } = recordOf(raw)
  // One ahead of the clock was asked before it: taken for now, it is the latest it can have been.
  const times = (all: unknown): number[] =>
    (Array.isArray(all) ? all : [])
      .filter(isTime)
      .map((at) => Math.min(at, now))
      .toSorted((one, other) => one - other)
      .slice(-MOST_KEPT)
  return {
    own: times(own),
    others: times(others),
    allowed: (Array.isArray(allowed) ? allowed : []).flatMap((one) => {
      const { most, seconds } = recordOf(one)
      return isTime(most) && isTime(seconds) && most >= 0 && seconds >= 0 ? [{ most, seconds }] : []
    }),
    saidAt: isTime(saidAt) ? Math.min(saidAt, now) : null,
    isUnsure: isUnsure === true
  }
}

export async function readTradeLimits(folder: string, now: number): Promise<TradeLimits> {
  try {
    const saved = recordOf(JSON.parse(await readText(join(folder, FILE))))
    const { at, up } = recordOf(saved.seen)
    const seen = isTime(at) && isTime(up) ? { at, up } : null
    // They are of the clock they were kept by, even when it was set back since.
    const then = seen?.at ?? now
    const time = (raw: unknown): number => (isTime(raw) && raw <= then + FURTHEST_MS ? raw : 0)
    const used = recordOf(saved.used)
    return {
      search: time(saved.search),
      read: time(saved.read),
      stoppedUntil: time(saved.stoppedUntil),
      unknownLeague: typeof saved.unknownLeague === 'string' ? saved.unknownLeague : null,
      used: { search: readUsed(used.search, then), read: readUsed(used.read, then) },
      seen
    }
  } catch {
    return NO_LIMITS
  }
}

export async function saveTradeLimits(folder: string, limits: TradeLimits): Promise<void> {
  const path = join(folder, FILE)
  await writeFile(`${path}.tmp`, JSON.stringify(limits))
  await putInPlace(`${path}.tmp`, path)
}
