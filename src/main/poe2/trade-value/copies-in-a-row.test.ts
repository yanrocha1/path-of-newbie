import { expect, it } from 'vitest'
import { createAskingForAi } from '../trade-tools/asking-for-ai'
import { copiesAt, FEW, playing, ring, SECOND, TEN } from './copies-in-a-row.test-support'

const ENOUGH = 37

it('ten in five minutes: each has its price in under fifteen seconds, and the site never sees too many', async () => {
  const { waited, site } = await copiesAt(TEN)
  for (const one of waited) {
    expect(one.for, `copied at ${one.at}`).not.toBeNull()
    expect(one.for!).toBeLessThan(15 * SECOND)
    expect(one.said.at(-1)).toBe('range')
  }
  expect(site.seen.refused).toBe(0)
  expect(site.seen.fullest).toBeLessThanOrEqual(0.8)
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
