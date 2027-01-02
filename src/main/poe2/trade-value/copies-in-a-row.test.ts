import { expect, it } from 'vitest'
import { createAskingForAi } from '../trade-tools/asking-for-ai'
import { copiesAt, FEW, playing, ring, SECOND, TEN } from './copies-in-a-row.test-support'

const ENOUGH = 37

it('ten in five minutes: each has a price in under twenty seconds, and the site never sees too many', async () => {
  const { waited, site } = await copiesAt(TEN)
  for (const one of waited) {
    expect(one.first, `copied at ${one.at}`).not.toBeNull()
    expect(one.first!).toBeLessThan(20 * SECOND)
    expect(one.said.at(-1)).toBe('range')
  }
  // The last one stayed on the screen, and its second search came by itself.
  expect(waited.at(-1)!.worth).not.toHaveProperty('atLeast')
  expect(site.seen.refused).toBe(0)
  expect(site.seen.fullest).toBeLessThanOrEqual(0.6)
})

it.each([
  [ENOUGH, 1],
  [FEW, 2]
])('with %i for sale the price and the list take %i searches', async (total, searches) => {
  const { desk, site, copy, time } = playing(total)
  const copied = copy(ring(0))
  await time.pass(20 * SECOND)
  const { worth } = await copied
  const { reads } = site.seen
  expect(await desk.forSaleOf(ring(0), worth)).toMatchObject({ ads: expect.any(Array) })
  expect(site.seen.searches).toHaveLength(searches)
  expect(site.seen.reads).toBe(reads)
})

it('an item copied again after another one goes on from what was found of it', async () => {
  const { site, copy, time } = playing(FEW)
  const all = [ring(0), ring(1), ring(0)].map(async (text, at) => {
    await time.wait(at * 1.5 * SECOND)
    return copy(text)
  })
  await time.pass(60 * SECOND)
  expect((await Promise.all(all)).at(-1)!.said.at(-1)).toBe('range')
  // The first search of each, and the second of the one that stayed.
  expect(site.seen.searches).toHaveLength(3)
})

it('what the app does by itself yields to the person in line, and gives up in time', async () => {
  const { turns, copy, time, site } = playing(FEW)
  const ai = createAskingForAi(turns)
  // In line for its second search.
  const copied = copy(ring(0))
  await time.pass(SECOND)
  const begun = time.real()
  const asked = ai
    .adsNow({ id: 'PretendSearch', total: 1, items: ['a'.repeat(64)] })
    .then((came) => ({ came, after: time.real() - begun }))
  await time.pass(20 * SECOND)
  expect(await asked).toMatchObject({ came: { is: 'wait' }, after: 0 })
  expect((await copied).said.at(-1)).toBe('range')
  expect(site.seen.reads).toBe(2)
})

it('what the person asks goes ahead of what the app was already waiting to ask', async () => {
  const { turns, time } = playing(ENOUGH)
  const done: string[] = []
  const turn = (by: 'person' | 'app', name: string) =>
    turns.inTurn(by, async () => {
      await time.wait(SECOND)
      done.push(name)
    })
  void turn('app', 'begun')
  void turn('app', 'list')
  void turn('person', 'copied')
  await time.pass(5 * SECOND)
  expect(done).toEqual(['begun', 'copied', 'list'])
})

it.each([15, 9])(
  'the time told in line is when the search goes, one copy each %i seconds',
  async (every) => {
    const { desk, time } = playing(FEW)
    const wrong: string[] = []
    let lines = 0
    let left = new AbortController()
    for (let at = 0; at < 40; at += 1) {
      left.abort()
      left = new AbortController()
      let told: number | null = null
      void desk.of(ring(at), left.signal, (worth) => {
        if (worth.is === 'queued' && worth.until !== undefined) {
          // Once told, it does not grow.
          if (told !== null && worth.until > told) {
            wrong.push(`copy ${at}: ${worth.until - told} ms later`)
          }
          told = worth.until
        } else if (told !== null) {
          lines += 1
          if (Math.abs(time.real() - told) > 50) {
            wrong.push(`copy ${at}: off by ${time.real() - told} ms`)
          }
          told = null
        }
      })
      await time.pass(every * SECOND)
    }
    expect(wrong).toEqual([])
    expect(lines).toBeGreaterThan(20)
  }
)

/** The same numbers each time. */
const chances = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0
  let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
}

it.each([2, 6, 12])(
  'leaves room for what the person searches in the browser meanwhile (%i)',
  async (seed) => {
    const next = chances(seed * 7919)
    const { copy, time, site } = playing(FEW)
    for (let at = 0; at < 200; at += 1) {
      if (next() < 0.15) {
        site.outside(1 + Math.floor(next() * 3))
      }
      void copy(ring(at))
      await time.pass((10 + next() * 10) * SECOND)
    }
    expect(site.seen.refused).toBe(0)
  }
)
