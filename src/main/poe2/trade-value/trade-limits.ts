import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { putInPlace, readText } from '../saved-data/held-files'

const FILE = 'poe2-trade-limits.json'
const SECOND = 1000
const HOUR = 60 * 60 * SECOND

/** Of what the site allows, the app uses at most this much, for the person may be on the site too. */
const SHARE = 0.6
/** Said nothing of how long, or nothing that can be read. */
const UNTOLD_MS = 10 * 60 * SECOND
const ROOM = 1.1
const ROOM_MS = 5 * SECOND
/** Anything further ahead is a clock that was wrong. */
const FURTHEST_MS = 7 * 24 * HOUR

/** What has to be known to not ask too much, from one copy to the next and after the app is closed. It
 *  has only times: nothing of what was looked for. */
export type TradeLimits = {
  /** When each of the two questions may be asked again, in ms. */
  readonly search: number
  readonly read: number
  /** The site refused: nothing is asked until then. */
  readonly stoppedUntil: number
  /** The league the site did not know, when that is why. */
  readonly unknownLeague: string | null
}

export const NO_LIMITS: TradeLimits = { search: 0, read: 0, stoppedUntil: 0, unknownLeague: null }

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

/** When the same may be asked again, by what the site says of its limits and of how much of them this
 *  connection already used. */
export function freeAgain(headers: Headers, now: number): number {
  const rules = (headers.get('x-rate-limit-rules') ?? '')
    .split(',')
    .map((rule) => rule.trim())
    .filter((rule) => /^[\w-]{1,40}$/.test(rule))
  let free = now
  for (const rule of rules) {
    const states = windowsOf(headers.get(`x-rate-limit-${rule}-state`))
    for (const { hits: most, seconds } of windowsOf(headers.get(`x-rate-limit-${rule}`))) {
      const state = states.find((one) => one.seconds === seconds)
      if (!state) {
        continue
      }
      if (state.held > 0) {
        free = Math.max(free, ahead(now, state.held * SECOND))
      }
      if (state.hits >= Math.max(1, Math.floor(most * SHARE))) {
        free = Math.max(free, ahead(now, seconds * SECOND))
      }
    }
  }
  return free
}

export async function readTradeLimits(folder: string, now: number): Promise<TradeLimits> {
  try {
    const saved = JSON.parse(await readText(join(folder, FILE))) as Record<string, unknown>
    const time = (raw: unknown): number =>
      typeof raw === 'number' && Number.isFinite(raw) && raw <= now + FURTHEST_MS ? raw : 0
    return {
      search: time(saved.search),
      read: time(saved.read),
      stoppedUntil: time(saved.stoppedUntil),
      unknownLeague: typeof saved.unknownLeague === 'string' ? saved.unknownLeague : null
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
