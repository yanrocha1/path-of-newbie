import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import {
  createCounter,
  type Counter,
  type CounterStorage,
  type DayShelf,
  type Numbers
} from '../../../../contagem/contar'
import { receive, type ServiceSettings } from '../../../../contagem/receber'
import { PING_TYPE, writePing } from '../../../shared/poe2/count/ping'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** Midnight in Brasília. */
const START = Date.UTC(2027, 2, 1, 3)
const KEY = 'k'.repeat(64)
const HOME = '203.0.113.7'

/** What Cloudflare keeps: the storage with its alarm and what it bills, and the shelf that expires. */
function pretendCloudflare() {
  const rows = new Map<string, unknown>()
  const days = new Map<string, { value: string; expiration: number }>()
  const used = { read: 0, written: 0, puts: 0, gets: 0 }
  const clock: { now: number; alarm: number | null; isShelfBroken: boolean } = {
    now: START,
    alarm: null,
    isShelfBroken: false
  }
  const storage: CounterStorage = {
    get: async (key) => {
      used.read += 1
      return structuredClone(rows.get(key))
    },
    list: async ({ prefix }) => {
      const found = [...rows].filter(([key]) => key.startsWith(prefix))
      used.read += found.length
      return new Map(structuredClone(found))
    },
    put: async (key, value) => {
      used.written += 1
      rows.set(key, structuredClone(value))
    },
    delete: async (keys) => {
      expect(keys.length).toBeLessThanOrEqual(128)
      used.written += keys.length
      return keys.filter((key) => rows.delete(key)).length
    },
    setAlarm: async (at) => {
      used.written += 1
      clock.alarm = at
    }
  }
  const shelf: DayShelf = {
    get: async (key) => {
      used.gets += 1
      const kept = days.get(key)
      return kept && kept.expiration * 1000 > clock.now ? kept.value : null
    },
    put: async (key, value, { expiration }) => {
      if (clock.isShelfBroken) {
        throw new Error('over the limit')
      }
      expect(expiration * 1000).toBeGreaterThan(clock.now + MINUTE)
      used.puts += 1
      days.set(key, { value, expiration })
    }
  }
  return { rows, days, used, clock, storage, shelf }
}

function openService(settings: Partial<ServiceSettings> = {}) {
  const cloud = pretendCloudflare()
  let counter = createCounter(cloud.storage, cloud.shelf)
  const service: Counter = {
    opened: (visit) => counter.opened(visit),
    numbers: (now) => counter.numbers(now)
  }
  const goTo = async (now: number): Promise<void> => {
    while (cloud.clock.alarm !== null && cloud.clock.alarm <= now) {
      cloud.clock.now = cloud.clock.alarm
      cloud.clock.alarm = null
      // Cloudflare wakes it from nothing: only what was kept is still there.
      counter = createCounter(cloud.storage, cloud.shelf)
      await counter.tidy(cloud.clock.now)
    }
    cloud.clock.now = now
  }
  const ask = (path: string, init: RequestInit): Promise<Response> =>
    receive(
      new Request(`https://count.test${path}`, init),
      { CONTADOR: service, CHAVE_DO_DONO: KEY, ...settings },
      cloud.clock.now
    )
  const post = (body: string, headers: Record<string, string> = {}): Promise<Response> =>
    ask('/aberto', {
      method: 'POST',
      body,
      headers: {
        'Content-Type': PING_TYPE,
        'Content-Length': String(Buffer.byteLength(body)),
        'CF-Connecting-IP': HOME,
        ...headers
      }
    })
  const open = async (id: string, home = HOME, version = '0.5.0'): Promise<number> =>
    (await post(writePing({ id, version }), { 'CF-Connecting-IP': home })).status
  const numbers = async (): Promise<Numbers> =>
    (await ask('/numeros', { headers: { Authorization: `Bearer ${KEY}` } })).json()
  return { ...cloud, goTo, ask, post, open, numbers }
}

it('counts each number once in the day, the last 7 days, the last 30, and now', async () => {
  const { goTo, open, numbers } = openService()
  const [ana, bia, caio, duda] = Array.from({ length: 4 }, () => randomUUID())
  await goTo(START + HOUR)
  await open(ana)
  await goTo(START + 23 * DAY + HOUR)
  await open(bia)
  await goTo(START + 28 * DAY + HOUR)
  await open(caio)
  await goTo(START + 29 * DAY + HOUR)
  await open(ana)
  await open(ana)
  await open(duda, HOME, '0.4.9')
  expect(await numbers()).toMatchObject({
    now: 2,
    day: 2,
    week: 4,
    month: 4,
    versions: { '0.5.0': 1, '0.4.9': 1 }
  })
  await goTo(START + 29 * DAY + HOUR + 19 * MINUTE)
  expect((await numbers()).now).toBe(2)
  await goTo(START + 29 * DAY + HOUR + 21 * MINUTE)
  expect((await numbers()).now).toBe(0)
  await goTo(START + 30 * DAY + HOUR)
  expect(await numbers()).toMatchObject({ day: 0, week: 3, month: 4 })
  await goTo(START + 53 * DAY + HOUR)
  expect(await numbers()).toMatchObject({ day: 0, week: 0, month: 3 })
  await goTo(START + 60 * DAY + HOUR)
  const { before, ...after } = await numbers()
  expect(after).toMatchObject({ day: 0, week: 0, month: 0 })
  expect(before).toEqual([
    { date: '2027-03-30', day: 2, week: 4, month: 4 },
    { date: '2027-03-29', day: 1, week: 2, month: 3 },
    { date: '2027-03-24', day: 1, week: 1, month: 2 },
    { date: '2027-03-01', day: 1, week: 1, month: 1 }
  ])
})

it('still counts as open who came in before midnight', async () => {
  const { goTo, open, numbers } = openService()
  await goTo(START + DAY - 5 * MINUTE)
  await open(randomUUID())
  await goTo(START + DAY + 5 * MINUTE)
  expect(await numbers()).toMatchObject({ now: 1, day: 0, week: 1 })
})

it('erases every drawn number in time, and never keeps an address', async () => {
  const { goTo, open, numbers, rows, days, clock } = openService()
  const id = randomUUID()
  await goTo(START)
  await open(id)
  const kept = (): string =>
    JSON.stringify([
      ...rows,
      ...[...days].filter(([, { expiration }]) => expiration * 1000 > clock.now)
    ])
  expect(kept()).toContain(id)
  expect(kept()).not.toContain(HOME)
  // Out of the storage Cloudflare could bring back for 30 days, at 02:00 of the next day.
  await goTo(START + DAY + 2 * HOUR)
  expect(JSON.stringify([...rows])).not.toContain(id)
  expect(kept()).toContain(id)
  expect(kept()).not.toContain(HOME)
  await goTo(START + 30 * DAY + 3 * HOUR)
  expect(kept()).not.toContain(id)
  expect((await numbers()).before).toEqual([{ date: '2027-03-01', day: 1, week: 1, month: 1 }])
})

it('tries to close the day again when the shelf refused it, and loses nobody', async () => {
  const { goTo, open, numbers, rows, clock } = openService()
  const id = randomUUID()
  await goTo(START + HOUR)
  await open(id)
  clock.isShelfBroken = true
  await goTo(START + DAY + 5 * HOUR)
  expect(await numbers()).toMatchObject({ day: 0, week: 1, before: [] })
  clock.isShelfBroken = false
  await goTo(START + DAY + 7 * HOUR)
  expect(JSON.stringify([...rows])).not.toContain(id)
  expect(await numbers()).toMatchObject({ week: 1, before: [{ day: 1 }] })
})

it('gives the numbers only to the key, and says nothing of why not', async () => {
  const { ask } = openService()
  const wrong = [undefined, 'Bearer ', KEY, `Bearer ${KEY}x`, `bearer ${KEY}`]
  for (const Authorization of wrong) {
    const answer = await ask('/numeros', { headers: Authorization ? { Authorization } : {} })
    expect([answer.status, await answer.text()]).toEqual([404, '{"ok":false}'])
  }
  for (const CHAVE_DO_DONO of ['', 'short']) {
    const other = openService({ CHAVE_DO_DONO })
    const headers = { Authorization: `Bearer ${CHAVE_DO_DONO}` }
    expect((await other.ask('/numeros', { headers })).status).toBe(404)
  }
})

it('takes the two words of the app and nothing more', async () => {
  const { post, ask, rows } = openService()
  const id = randomUUID()
  const refused: [string, Record<string, string>, number][] = [
    [JSON.stringify({ id, version: '0.5.0', name: 'x' }), {}, 400],
    [JSON.stringify({ id: 'a-person', version: '0.5.0' }), {}, 400],
    [JSON.stringify({ id, version: '<b>' }), {}, 400],
    ['[]', {}, 400],
    ['null', {}, 400],
    ['x'.repeat(201), {}, 413],
    [writePing({ id, version: '0.5.0' }), { 'Content-Length': '' }, 413],
    [writePing({ id, version: '0.5.0' }), { 'Content-Type': 'text/plain' }, 415]
  ]
  for (const [body, headers, status] of refused) {
    expect((await post(body, headers)).status, body).toBe(status)
  }
  expect((await ask('/aberto', {})).status).toBe(405)
  expect(rows.size).toBe(0)
})

it('stops one address that invents numbers, and leaves the others alone', async () => {
  const { open, numbers } = openService()
  const statuses: number[] = []
  for (let n = 0; n < 200; n += 1) {
    // The same house, by any of the addresses it has.
    statuses.push(await open(randomUUID(), `2001:db8:1:1::${n.toString(16)}`))
  }
  expect(statuses.filter((status) => status === 200)).toHaveLength(20)
  expect(statuses.at(-1)).toBe(429)
  expect(await open(randomUUID())).toBe(200)
  expect((await numbers()).day).toBe(21)
})

it('fits a thousand people all day long in the free plan', async () => {
  const { goTo, post, used, numbers } = openService()
  const people = Array.from({ length: 1000 }, (_, n) => ({
    id: randomUUID(),
    home: `198.51.${n >> 8}.${n & 255}`,
    next: START + (n % 15) * MINUTE
  }))
  let requests = 0
  for (let now = START; now < START + DAY; now += MINUTE) {
    await goTo(now)
    for (const one of people) {
      if (one.next <= now) {
        requests += 1
        const answer = await post(writePing({ id: one.id, version: '0.5.0' }), {
          'CF-Connecting-IP': one.home
        })
        const { again }: { again?: number } = await answer.json()
        one.next = now + (again ?? 60) * MINUTE
      }
    }
    if (now === START + 12 * HOUR) {
      expect(await numbers()).toMatchObject({ now: 1000, day: 1000 })
    }
  }
  await goTo(START + DAY + 2 * HOUR)
  expect(requests).toBeLessThan(75_000)
  expect(used.written).toBeLessThan(80_000)
  expect(used.read).toBeLessThan(500_000)
  expect(used.puts).toBe(1)
}, 60_000)
