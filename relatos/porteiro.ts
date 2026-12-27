// Counts what came in, one report at a time: KV answers late and to many at once, so with it alone a
// hundred reports sent together would all be the first. It never holds a report nor an address.
const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
export const KEEP_DAYS = 90
const DAY_PREFIX = 'dia:'
const HOUR_KEY = 'hora'

/** What it uses of the storage of a Durable Object. */
export type GateStorage = {
  list(options: { prefix?: string }): Promise<Map<string, unknown>>
  put(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<boolean>
  setAlarm(at: number): Promise<void>
}

export type GateLimits = { ofHour: number; ofDay: number; bytesOfDay: number; bytes: number }
export type Visit = { id: string; bytes: number; address: string; now: number; limits: GateLimits }

export type Gate = {
  /** `go`: there is room, and it is already counted. `kept`: this number is here. */
  enter(visit: Visit): Promise<'go' | 'kept' | 'hour' | 'full'>
  /** It is in the storage, and its number belongs to it from now on. */
  done(id: string): Promise<void>
  /** It could not be stored, so it takes no room. */
  release(id: string): Promise<void>
}

type Taken = { id: string; bytes: number; isKept: boolean }
/** The secret goes with its hour, and then nobody can tell whose the marks were. */
type Hour = { n: number; secret: string; homes: Record<string, number> }

/** One home has a whole block of the new addresses, so only its first half tells who it is. */
export function homeOf(address: string): string {
  if (!address.includes(':')) {
    return address
  }
  const [before = '', after] = address.toLowerCase().split('::')
  const start = before.split(':').filter(Boolean)
  const end = after?.split(':').filter(Boolean) ?? []
  const missing = after === undefined ? 0 : Math.max(0, 8 - start.length - end.length)
  return [...start, ...Array<string>(missing).fill('0'), ...end]
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':')
}

const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

async function markOf(address: string, secret: string): Promise<string> {
  const text = new TextEncoder()
  const signing = await crypto.subtle.importKey(
    'raw',
    text.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const signed = await crypto.subtle.sign('HMAC', signing, text.encode(homeOf(address)))
  return hex(new Uint8Array(signed).subarray(0, 16))
}

export function createGate(storage: GateStorage): Gate & { tidy(now: number): Promise<void> } {
  const days = new Map<number, Taken[]>()
  let hour: Hour | null = null
  let loading: Promise<void> | null = null

  async function load(): Promise<void> {
    for (const [key, value] of await storage.list({})) {
      if (key === HOUR_KEY) {
        hour = value as Hour
      } else if (key.startsWith(DAY_PREFIX)) {
        days.set(Number(key.slice(DAY_PREFIX.length)), value as Taken[])
      }
    }
  }
  const ready = (): Promise<void> =>
    (loading ??= load().catch((error: unknown) => {
      loading = null
      throw error
    }))

  /** With nothing left to forget it sleeps for good. */
  async function wakeToTidy(): Promise<void> {
    const oldest = Math.min(...days.keys())
    const next = hour ? (hour.n + 1) * HOUR_MS : (oldest + KEEP_DAYS + 1) * DAY_MS
    if (Number.isFinite(next)) {
      await storage.setAlarm(next)
    }
  }

  async function tidy(now: number): Promise<void> {
    await ready()
    const gone: string[] = []
    if (hour && hour.n < Math.floor(now / HOUR_MS)) {
      hour = null
      gone.push(HOUR_KEY)
    }
    for (const day of days.keys()) {
      if (day + KEEP_DAYS < Math.floor(now / DAY_MS)) {
        days.delete(day)
        gone.push(`${DAY_PREFIX}${day}`)
      }
    }
    await Promise.all(gone.map((key) => storage.delete(key)))
    await wakeToTidy()
  }

  function hasRoom({ bytes, limits }: Visit, today: number): boolean {
    const total = (taken: readonly Taken[]): number =>
      taken.reduce((sum, one) => sum + one.bytes, bytes)
    const ofDay = days.get(today) ?? []
    return (
      ofDay.length < limits.ofDay &&
      total(ofDay) <= limits.bytesOfDay &&
      total([...days.values()].flat()) <= limits.bytes
    )
  }

  async function change(id: string, to: (of: Taken[]) => Taken[]): Promise<void> {
    await ready()
    for (const [day, taken] of days) {
      if (taken.some((one) => one.id === id)) {
        days.set(day, to(taken))
        await storage.put(`${DAY_PREFIX}${day}`, days.get(day))
      }
    }
  }

  return {
    tidy,
    async enter(visit) {
      const { id, bytes, address, now, limits } = visit
      await ready()
      const n = Math.floor(now / HOUR_MS)
      const today = Math.floor(now / DAY_MS)
      if ((hour && hour.n < n) || [...days.keys()].some((day) => day + KEEP_DAYS < today)) {
        await tidy(now)
      }
      const secret = hex(crypto.getRandomValues(new Uint8Array(32)))
      const current = (hour ??= { n, secret, homes: {} })
      const mark = await markOf(address, current.secret)

      // From here until it is counted nothing waits, so nobody else gets in between.
      // First of all: whoever tries again after a slow answer must hear yes, whatever the limits say.
      if ([...days.values()].some((day) => day.some((one) => one.id === id && one.isKept))) {
        return 'kept'
      }
      const sent = current.homes[mark] ?? 0
      if (sent >= limits.ofHour) {
        return 'hour'
      }
      if (!hasRoom(visit, today)) {
        return 'full'
      }
      current.homes[mark] = sent + 1
      const taken = [...(days.get(today) ?? []), { id, bytes, isKept: false }]
      days.set(today, taken)
      await Promise.all([
        storage.put(HOUR_KEY, hour ?? current),
        storage.put(`${DAY_PREFIX}${today}`, taken),
        wakeToTidy()
      ])
      return 'go'
    },
    done: (id) =>
      change(id, (taken) => taken.map((one) => (one.id === id ? { ...one, isKept: true } : one))),
    release: (id) =>
      change(id, (taken) => {
        const at = taken.findIndex((one) => one.id === id && !one.isKept)
        return at === -1 ? taken : taken.toSpliced(at, 1)
      })
  }
}
