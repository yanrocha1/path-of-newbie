// What the person reads while the second search waits, and when a connection drops.
import { expect, it } from 'vitest'
import { saleAdvice } from '../../../shared/poe2/copied-item'
import type { CopiedWorth } from '../../../shared/poe2/trade'
import { copiesAt, playing, ring, SECOND } from './copies-in-a-row.test-support'
import { ad, found, read } from './pretend-trade-site.test-support'

const ENOUGH = 37
const FOCUS =
  'Item Class: Foci\nRarity: Rare\nDoom Song\nDruidic Focus\n--------\nEnergy Shield: 135\n--------\nItem Level: 82\n--------\n+120 to maximum Life\n+130 to maximum Mana'

/** Those with as much shield ask twice as much, and only the second search asks for it. */
const shieldIsDear =
  (answer: typeof fetch): typeof fetch =>
  async (address, init) => {
    const came = await answer(address, init)
    const isDear = /"es":/.test(String(init?.body)) || String(address).includes('query=Shield')
    const { body } = String(address).includes('/fetch/')
      ? read(...[1, 1.02, 1.04, 1.06, 1.08].map((by) => ad((isDear ? 6 : 3) * by, 'exalted')))
      : found(5, 150)
    return came.ok
      ? Response.json(isDear && init?.body ? { ...(body as object), id: 'Shield' } : body, {
          headers: came.headers
        })
      : came
  }

it.each([0, 8, 12, 14, 17])(
  'after %i searches, a value the second one may raise is never told as the last word',
  async (before) => {
    const { copy, time, site } = playing(ENOUGH, shieldIsDear)
    for (let at = 0; at < before; at += 1) {
      void copy(ring(at))
      await time.pass(8 * SECOND)
    }
    const told: CopiedWorth[] = []
    const copied = copy(FOCUS, (worth) => told.push(worth))
    await time.pass(300 * SECOND)
    await copied
    const values = told.flatMap((worth) => (worth.is === 'range' ? [worth] : []))
    for (const worth of values.slice(0, -1)) {
      expect(worth).toMatchObject({ low: 3, high: 3, atLeast: true, trust: 'low' })
      expect(worth).not.toHaveProperty('sale')
      expect(worth).not.toHaveProperty('canCheck')
      expect(saleAdvice(worth).is).toBe('high')
    }
    // By itself, without another copy.
    expect(values.at(-1)).toMatchObject({ low: 6 })
    expect(values.at(-1)).not.toHaveProperty('atLeast')
    expect(values.length).toBe(before > 0 ? 2 : 1)
    expect(site.seen.refused).toBe(0)
  }
)

it('the second search of an item left behind is not made, and copied again it goes on from there', async () => {
  const { copy, time, site } = playing(ENOUGH, shieldIsDear)
  for (let at = 0; at < 14; at += 1) {
    void copy(ring(at))
    await time.pass(8 * SECOND)
  }
  void copy(FOCUS)
  // Long enough for its first search.
  await time.pass(20 * SECOND)
  const searches = site.seen.searches.length
  void copy(ring(0))
  await time.pass(120 * SECOND)
  expect(site.seen.searches).toHaveLength(searches)
  const again = copy(FOCUS)
  await time.pass(120 * SECOND)
  expect((await again).worth).toMatchObject({ low: 6 })
  expect(site.seen.searches).toHaveLength(searches + 1)
})

/** So many questions that go wrong, and how, after the first ones. */
const wrongFor = (from: number, many: number, wrong: () => Response) => {
  let asked = 0
  const through =
    (answer: typeof fetch): typeof fetch =>
    async (address, init) => {
      asked += 1
      return asked > from && asked <= from + many ? wrong() : answer(address, init)
    }
  return { through, asked: () => asked }
}
const dropped = (): Response => {
  throw new TypeError('fetch failed')
}
const page = (): Response =>
  new Response('<html>', { status: 520, headers: { 'Content-Type': 'text/html' } })

it.each([
  ['a connection that drops', dropped],
  ['a page of error', page]
])('%s is asked once more by itself, two seconds later', async (_what, wrong) => {
  for (const from of [0, 1]) {
    const { through, asked } = wrongFor(from, 1, wrong)
    const { copy, time } = playing(ENOUGH, through)
    const copied = copy(ring(0))
    await time.pass(10 * SECOND)
    const { worth, for: after } = await copied
    expect(worth).toMatchObject({ is: 'range' })
    expect(after).toBeLessThan(4 * SECOND)
    expect(asked()).toBe(3)
  }
})

it('down twice, it says so and is looked for again after five seconds', async () => {
  const { through, asked } = wrongFor(0, 2, dropped)
  const { copy, time } = playing(ENOUGH, through)
  const copied = copy(ring(0))
  await time.pass(3 * SECOND)
  expect((await copied).worth).toMatchObject({ is: 'failed', why: 'lost' })
  const soon = copy(ring(0))
  await time.pass(SECOND)
  expect((await soon).worth).toMatchObject({ is: 'failed', why: 'lost' })
  expect(asked()).toBe(2)
  await time.pass(5 * SECOND)
  const later = copy(ring(0))
  await time.pass(SECOND)
  expect((await later).worth).toMatchObject({ is: 'range' })
})

it('a second search that drops leaves the first as the least, and only that one is made again', async () => {
  const { through, asked } = wrongFor(2, 2, dropped)
  const { copy, time } = playing(ENOUGH, (answer) => through(shieldIsDear(answer)))
  const copied = copy(FOCUS)
  await time.pass(10 * SECOND)
  expect((await copied).worth).toMatchObject({ low: 3, atLeast: true, trust: 'low' })
  expect(asked()).toBe(4)
  await time.pass(5 * SECOND)
  const again = copy(FOCUS)
  await time.pass(20 * SECOND)
  expect((await again).worth).toMatchObject({ low: 6 })
  expect(asked()).toBe(6)
})

it('a search the site does not take never goes again as it is', async () => {
  const { through, asked } = wrongFor(0, 99, () =>
    Response.json({ error: { code: 2, message: 'Invalid query' } }, { status: 400 })
  )
  const { copy, time } = playing(ENOUGH, through)
  for (let at = 0; at < 3; at += 1) {
    const copied = copy(ring(0))
    await time.pass(90 * SECOND)
    expect((await copied).worth).toMatchObject({ is: 'failed', why: 'bad-search' })
  }
  expect(asked()).toBe(1)
})

it('a refusal is never insisted on', async () => {
  const { through, asked } = wrongFor(0, 1, () => new Response('{}', { status: 403 }))
  const { copy, time } = playing(ENOUGH, through)
  const copied = copy(ring(0))
  await time.pass(60 * SECOND)
  expect((await copied).worth).toMatchObject({ is: 'stopped' })
  expect(asked()).toBe(1)
})

it('with few for sale, none has a price told for sure before its second search', async () => {
  const { waited } = await copiesAt([0, 5, 10, 15, 20, 25, 30, 35, 40])
  for (const { worth } of waited.slice(0, -1)) {
    if (worth?.is === 'range' && worth.why === 'one-search') {
      expect(worth).toMatchObject({ atLeast: true, trust: 'low' })
    }
  }
  expect(waited.at(-1)!.worth).not.toHaveProperty('atLeast')
})
