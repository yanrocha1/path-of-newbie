// Counts the open apps, one ping at a time. It never holds an internet address in its storage.
//
// Cloudflare can bring back what a Durable Object erased in the last 30 days. So the numbers of each
// app stay here only until their day closes; then they go to KV, which erases them by itself.
import { homeOf } from '../relatos/porteiro'
import { PING_MINUTES, type Ping } from '../src/shared/poe2/count/ping'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
/** The day turns at midnight in Brasília, which has no summer time. */
const BRASILIA_MS = 3 * HOUR_MS
/** A day closes later than it ends: who is still open since yesterday counts as open now. */
const CLOSES_AFTER_MS = 2 * HOUR_MS
/** A ping may be late by this much and the app still counts as open. */
const SLACK_MINUTES = 5
const CALM_MINUTES = 60
const WEEK = 7
export const MONTH = 30
const MOST_AT_ONCE = 128

const OPEN = 'aberto:'
const INSTALLS = 'instalacoes:'
const TOTAL = 'total:'

export const dayOf = (now: number): number => Math.floor((now - BRASILIA_MS) / DAY_MS)
const startOf = (day: number): number => day * DAY_MS + BRASILIA_MS
export const dateOf = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10)

/** What it uses of the storage of a Durable Object. */
export type CounterStorage = {
  get(key: string): Promise<unknown>
  list(options: { prefix: string }): Promise<Map<string, unknown>>
  put(key: string, value: unknown): Promise<void>
  delete(keys: string[]): Promise<number>
  setAlarm(at: number): Promise<void>
}
/** What it uses of Workers KV: the numbers of each closed day, for as long as a month needs them. */
export type DayShelf = {
  get(key: string): Promise<string | null>
  put(key: string, value: string, options: { expiration: number }): Promise<void>
}

export type CounterLimits = {
  /** Of one internet address, in an hour. */
  ofHome: number
  newOfHome: number
  /** Of everyone. After `calm` in an hour, the apps are asked to come once an hour. */
  calm: number
  ofHour: number
  installsOfDay: number
}
export type Visit = Ping & { address: string; now: number; limits: CounterLimits }

type Open = { until: number; version: string }
export type DayTotal = { day: number; week: number; month: number }

const isOpen = (kept: unknown): kept is Open =>
  typeof Object(kept).until === 'number' && typeof Object(kept).version === 'string'
const isTotal = (kept: unknown): kept is DayTotal => typeof Object(kept).month === 'number'

export type Numbers = DayTotal & {
  now: number
  versions: Record<string, number>
  /** The closed days, the newest first. */
  before: (DayTotal & { date: string })[]
}

export type Counter = {
  /** In how many minutes to come again, or null when there is no room. */
  opened(visit: Visit): Promise<number | null>
  numbers(now: number): Promise<Numbers>
}

export function createCounter(
  storage: CounterStorage,
  shelf: DayShelf
): Counter & { tidy(now: number): Promise<void> } {
  /** Only in memory: the addresses are gone with the hour, or sooner, when this goes to sleep. */
  let hour = { n: 0, all: 0, homes: new Map<string, { all: number; fresh: number }>() }

  /** One after the other, or two would count the same place. */
  let last: Promise<unknown> = Promise.resolve()
  function inTurn<T>(action: () => Promise<T>): Promise<T> {
    const next = last.then(action)
    last = next.catch(() => undefined)
    return next
  }

  const wakeToClose = (now: number): Promise<void> =>
    storage.setAlarm(startOf(dayOf(now - CLOSES_AFTER_MS) + 1) + CLOSES_AFTER_MS)

  async function opened({ id, version, address, now, limits }: Visit): Promise<number | null> {
    const n = Math.floor(now / HOUR_MS)
    if (hour.n !== n) {
      hour = { n, all: 0, homes: new Map() }
    }
    const place = homeOf(address)
    const home = hour.homes.get(place) ?? { all: 0, fresh: 0 }
    if (hour.all >= limits.ofHour || home.all >= limits.ofHome) {
      return null
    }
    hour.all += 1
    home.all += 1
    hour.homes.set(place, home)
    const again = hour.all > limits.calm ? CALM_MINUTES : PING_MINUTES
    const until = now + (again + SLACK_MINUTES) * MINUTE_MS

    const day = dayOf(now)
    const key = `${OPEN}${day}:${id}`
    const before = await storage.get(key)
    if (
      isOpen(before) &&
      before.version === version &&
      until - before.until < SLACK_MINUTES * MINUTE_MS
    ) {
      return again
    }
    if (!isOpen(before)) {
      const installs = Number((await storage.get(`${INSTALLS}${day}`)) ?? 0)
      if (home.fresh >= limits.newOfHome || installs >= limits.installsOfDay) {
        return null
      }
      home.fresh += 1
      await storage.put(`${INSTALLS}${day}`, installs + 1)
      if (installs === 0) {
        await wakeToClose(now)
      }
    }
    await storage.put(key, { until, version } satisfies Open)
    return again
  }

  async function rowsByDay(): Promise<Map<number, Map<string, Open>>> {
    const days = new Map<number, Map<string, Open>>()
    for (const [key, value] of await storage.list({ prefix: OPEN })) {
      const [day = '', id = ''] = key.slice(OPEN.length).split(':')
      const rows = days.get(Number(day)) ?? new Map<string, Open>()
      if (isOpen(value)) {
        rows.set(id, value)
      }
      days.set(Number(day), rows)
    }
    return days
  }

  /** `here`: the days that were not closed yet. */
  async function totalOf(day: number, here: Map<number, Map<string, Open>>): Promise<DayTotal> {
    const seen = new Set(here.get(day)?.keys())
    const total = { day: seen.size, week: seen.size, month: seen.size }
    for (let back = 1; back < MONTH; back += 1) {
      const rows = here.get(day - back)
      const ids = rows ? rows.keys() : ((await shelf.get(`dia:${day - back}`)) ?? '').split('\n')
      for (const id of ids) {
        if (id) {
          seen.add(id)
        }
      }
      total.month = seen.size
      if (back < WEEK) {
        total.week = seen.size
      }
    }
    return total
  }

  async function close(
    day: number,
    here: Map<number, Map<string, Open>>,
    now: number
  ): Promise<void> {
    const rows = here.get(day) ?? new Map<string, Open>()
    // With its total written it was already closed, and only the erasing was cut in the middle.
    if ((await storage.get(`${TOTAL}${day}`)) === undefined) {
      const total = await totalOf(day, here)
      const ends = startOf(day + MONTH) + CLOSES_AFTER_MS
      // KV refuses an end that is about to come, and nobody would ask for that day any more.
      if (ends > now + HOUR_MS) {
        await shelf.put(`dia:${day}`, [...rows.keys()].join('\n'), {
          expiration: Math.floor(ends / 1000)
        })
      }
      await storage.put(`${TOTAL}${day}`, total)
    }
    const gone = [`${INSTALLS}${day}`, ...Array.from(rows.keys(), (id) => `${OPEN}${day}:${id}`)]
    for (let at = 0; at < gone.length; at += MOST_AT_ONCE) {
      await storage.delete(gone.slice(at, at + MOST_AT_ONCE))
    }
    here.delete(day)
  }

  async function tidy(now: number): Promise<Map<number, Map<string, Open>>> {
    const here = await rowsByDay()
    const open = dayOf(now - CLOSES_AFTER_MS)
    const ended = [...here.keys()].filter((day) => day < open).toSorted((one, two) => one - two)
    try {
      for (const day of ended) {
        await close(day, here, now)
      }
    } catch {
      await storage.setAlarm(now + HOUR_MS)
      return here
    }
    if (here.size > 0) {
      await wakeToClose(now)
    }
    return here
  }

  async function numbers(now: number): Promise<Numbers> {
    const here = await tidy(now)
    const today = dayOf(now)
    const total = await totalOf(today, here)
    const open = new Set<string>()
    for (const rows of here.values()) {
      for (const [id, { until }] of rows) {
        if (until > now) {
          open.add(id)
        }
      }
    }
    const versions: Record<string, number> = {}
    for (const { version } of here.get(today)?.values() ?? []) {
      versions[version] = (versions[version] ?? 0) + 1
    }
    const kept = await storage.list({ prefix: TOTAL })
    const before = [...kept]
      .flatMap(([key, value]) =>
        isTotal(value) ? [{ ...value, at: Number(key.slice(TOTAL.length)) }] : []
      )
      .toSorted((one, two) => two.at - one.at)
      .slice(0, MONTH)
      .map(({ at, ...of }) => ({ date: dateOf(at), ...of }))
    return { now: open.size, ...total, versions, before }
  }

  return {
    opened: (visit) => inTurn(() => opened(visit)),
    numbers: (now) => inTurn(() => numbers(now)),
    tidy: (now) => inTurn(async () => void (await tidy(now)))
  }
}
