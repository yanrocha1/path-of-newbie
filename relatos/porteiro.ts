// Counts what came in, one report at a time: KV answers late and to many at once, so with it alone a
// hundred reports sent together would all be the first. It never holds a report nor an address.
const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
export const KEEP_DAYS = 90
export const KEEP_PHOTOS_DAYS = 30

/** Up to the first version of this service: everything of a day in one entry. */
const OLD_DAY = 'dia:'
const SUM = 'soma:'
const ONE = 'um:'
const OF_DAY = 'do-dia:'
const HOUR_KEY = 'hora'
const PHOTOS_KEY = 'fotos'

/** What it uses of the storage of a Durable Object. */
export type GateStorage = {
  get(key: string): Promise<unknown>
  list(options: { prefix: string }): Promise<Map<string, unknown>>
  put(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<boolean>
  setAlarm(at: number): Promise<void>
}

export type RoomLimits = { ofDay: number; bytesOfDay: number; bytes: number }
/** Two boxes that never take each other's room: pictures cannot keep a report of only words out. */
export type GateLimits = { ofHour: number; withPhotos: RoomLimits; onlyWords: RoomLimits }
export type Visit = {
  id: string
  /** Of the words, and of all its pictures. */
  bytes: number
  photos: number
  address: string
  now: number
  limits: GateLimits
  /** The print of its secret; null in what the apps up to 0.12.1 send. */
  lock: string | null
}
export type Question = {
  asks: readonly { id: string; lock: string }[]
  address: string
  now: number
  ofHour: number
}

export type Gate = {
  /** `go`: there is room, and it is already counted. `kept`: this number is here. */
  enter(visit: Visit): Promise<'go' | 'kept' | 'hour' | 'full'>
  /** It is in the storage, and its number belongs to it from now on. */
  done(id: string): Promise<void>
  /** It could not be stored, so it takes no room. */
  release(id: string): Promise<void>
  /** Whether each number is here with that secret. A number that does not exist, one of an old app and
   *  a wrong secret are all the same no. */
  opens(question: Question): Promise<boolean[] | 'hour'>
}

type One = { day: number; bytes: number; photos: number; isKept: boolean; lock?: string }
type Sum = { n: number; bytes: number; photos: number }
type DaySum = { withPhotos: Sum; onlyWords: Sum }
type Photos = { bytes: number; lookedAt: number }
/** The secret goes with its hour, and then nobody can tell whose the marks were. */
type Hour = { n: number; secret: string; homes: Record<string, number> }

/** Only in memory, so asking writes nothing. Past this many homes nobody asks until the hour turns. */
const MOST_ASKING = 10_000
type Asking = { n: number; secret: string; homes: Map<string, number> }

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

const nothing = (): Sum => ({ n: 0, bytes: 0, photos: 0 })
const boxOf = ({ photos }: Pick<One, 'photos'>): keyof DaySum =>
  photos > 0 ? 'withPhotos' : 'onlyWords'

export function createGate(
  storage: GateStorage,
  /** How many bytes of pictures are there now: they end sooner, and the owner may erase them. */
  photosKept: () => Promise<number>
): Gate & { tidy(now: number): Promise<void> } {
  const days = new Map<number, DaySum>()
  let photos: Photos = { bytes: 0, lookedAt: 0 }
  let hour: Hour | null = null
  let asking: Asking | null = null
  let loading: Promise<void> | null = null

  /** What the first version wrote. Its pictures were kept with the words, and count as words. */
  async function takeOld(): Promise<void> {
    for (const [key, value] of await storage.list({ prefix: OLD_DAY })) {
      const day = Number(key.slice(OLD_DAY.length))
      const sum = days.get(day) ?? { withPhotos: nothing(), onlyWords: nothing() }
      for (const { id, bytes, isKept, lock } of value as (Omit<One, 'day'> & { id: string })[]) {
        sum.withPhotos.n += 1
        sum.withPhotos.bytes += bytes
        await write(id, { day, bytes, photos: 0, isKept, ...(lock && { lock }) })
      }
      days.set(day, sum)
      await storage.put(`${SUM}${day}`, sum)
      await storage.delete(key)
    }
  }
  async function load(): Promise<void> {
    for (const [key, value] of await storage.list({ prefix: SUM })) {
      days.set(Number(key.slice(SUM.length)), value as DaySum)
    }
    hour = ((await storage.get(HOUR_KEY)) as Hour | undefined) ?? null
    photos = ((await storage.get(PHOTOS_KEY)) as Photos | undefined) ?? photos
    await takeOld()
  }
  const ready = (): Promise<void> =>
    (loading ??= load().catch((error: unknown) => {
      loading = null
      throw error
    }))

  /** One after the other, or two would both find the last place free. */
  let last: Promise<unknown> = Promise.resolve()
  function inTurn<T>(action: () => Promise<T>): Promise<T> {
    const next = last.then(ready).then(action)
    last = next.catch(() => undefined)
    return next
  }

  const find = async (id: string): Promise<One | undefined> =>
    (await storage.get(`${ONE}${id}`)) as One | undefined
  const write = (id: string, one: One): Promise<unknown> =>
    Promise.all([storage.put(`${ONE}${id}`, one), storage.put(`${OF_DAY}${one.day}:${id}`, 0)])

  /** Counts it in, or with -1 out. */
  function count(one: One, by: 1 | -1): Promise<unknown> {
    const day = days.get(one.day) ?? { withPhotos: nothing(), onlyWords: nothing() }
    const sum = day[boxOf(one)]
    sum.n += by
    sum.bytes += by * one.bytes
    sum.photos += by * one.photos
    photos.bytes = Math.max(0, photos.bytes + by * one.photos)
    days.set(one.day, day)
    return Promise.all([
      storage.put(`${SUM}${one.day}`, day),
      ...(one.photos > 0 ? [storage.put(PHOTOS_KEY, photos)] : [])
    ])
  }

  /** With nothing left to forget it sleeps for good. */
  async function wakeToTidy(): Promise<void> {
    const oldest = Math.min(...days.keys())
    const next = hour ? (hour.n + 1) * HOUR_MS : (oldest + KEEP_DAYS + 1) * DAY_MS
    if (Number.isFinite(next)) {
      await storage.setAlarm(next)
    }
  }

  async function tidy(now: number): Promise<void> {
    const gone: string[] = []
    if (hour && hour.n < Math.floor(now / HOUR_MS)) {
      hour = null
      gone.push(HOUR_KEY)
    }
    for (const day of Array.from(days.keys())) {
      if (day + KEEP_DAYS < Math.floor(now / DAY_MS)) {
        const prefix = `${OF_DAY}${day}:`
        for (const key of (await storage.list({ prefix })).keys()) {
          gone.push(key, `${ONE}${key.slice(prefix.length)}`)
        }
        days.delete(day)
        gone.push(`${SUM}${day}`)
      }
    }
    if (days.size === 0) {
      photos = { bytes: 0, lookedAt: 0 }
      gone.push(PHOTOS_KEY)
    }
    await Promise.all(gone.map((key) => storage.delete(key)))
    await wakeToTidy()
  }

  function hasRoom(visit: Visit, today: number): boolean {
    const box = boxOf(visit)
    const limits = visit.limits[box]
    const size = visit.bytes + visit.photos
    const ofDay = days.get(today)?.[box] ?? nothing()
    const words = [...days.values()].reduce((sum, day) => sum + day[box].bytes, 0)
    return (
      ofDay.n < limits.ofDay &&
      ofDay.bytes + ofDay.photos + size <= limits.bytesOfDay &&
      words + (box === 'withPhotos' ? photos.bytes : 0) + size <= limits.bytes
    )
  }

  /** Counting them there takes from the plan's lists of a day, so only when it matters and once an hour. */
  async function lookAtPhotos(n: number): Promise<void> {
    if (photos.lookedAt === n) {
      return
    }
    photos.lookedAt = n
    try {
      photos.bytes = await photosKept()
    } catch {
      // The older count is never too low.
    }
    await storage.put(PHOTOS_KEY, photos)
  }

  const newSecret = (): string => hex(crypto.getRandomValues(new Uint8Array(32)))

  async function asksTooMuch({ address, now, ofHour }: Question): Promise<boolean> {
    const n = Math.floor(now / HOUR_MS)
    if (asking?.n !== n) {
      asking = { n, secret: newSecret(), homes: new Map() }
    }
    const { homes, secret } = asking
    const mark = await markOf(address, secret)
    const asked = homes.get(mark) ?? 0
    if (asked >= ofHour || (asked === 0 && homes.size >= MOST_ASKING)) {
      return true
    }
    homes.set(mark, asked + 1)
    return false
  }

  async function enter(visit: Visit): ReturnType<Gate['enter']> {
    const { id, bytes, address, now, limits, lock } = visit
    const n = Math.floor(now / HOUR_MS)
    const today = Math.floor(now / DAY_MS)
    if ((hour && hour.n < n) || [...days.keys()].some((day) => day + KEEP_DAYS < today)) {
      await tidy(now)
    }
    // First of all: whoever tries again after a slow answer must hear yes, whatever the limits say.
    const before = await find(id)
    if (before?.isKept) {
      return 'kept'
    }
    hour ??= { n, secret: newSecret(), homes: {} }
    const mark = await markOf(address, hour.secret)
    const sent = hour.homes[mark] ?? 0
    if (sent >= limits.ofHour) {
      return 'hour'
    }
    if (before) {
      // Counted, and never stored nor released: the service was cut in the middle.
      await forget(id, before)
    }
    if (!hasRoom(visit, today)) {
      if (visit.photos === 0) {
        return 'full'
      }
      await lookAtPhotos(n)
      if (!hasRoom(visit, today)) {
        return 'full'
      }
    }
    hour.homes[mark] = sent + 1
    const one = { day: today, bytes, photos: visit.photos, isKept: false, ...(lock && { lock }) }
    await Promise.all([storage.put(HOUR_KEY, hour), write(id, one), count(one, 1)])
    await wakeToTidy()
    return 'go'
  }

  const forget = (id: string, one: One): Promise<unknown> =>
    Promise.all([
      storage.delete(`${ONE}${id}`),
      storage.delete(`${OF_DAY}${one.day}:${id}`),
      count(one, -1)
    ])

  return {
    tidy: (now) => inTurn(() => tidy(now)),
    enter: (visit) => inTurn(() => enter(visit)),
    async opens(question) {
      if (await asksTooMuch(question)) {
        return 'hour'
      }
      await ready()
      const oldest = Math.floor(question.now / DAY_MS) - KEEP_DAYS
      return Promise.all(
        question.asks.map(async ({ id, lock }) => {
          const one = await find(id)
          return one !== undefined && one.isKept && one.lock === lock && one.day >= oldest
        })
      )
    },
    done: (id) =>
      inTurn(async () => {
        const one = await find(id)
        if (one) {
          await storage.put(`${ONE}${id}`, { ...one, isKept: true })
        }
      }),
    release: (id) =>
      inTurn(async () => {
        const one = await find(id)
        if (one && !one.isKept) {
          await forget(id, one)
        }
      })
  }
}
