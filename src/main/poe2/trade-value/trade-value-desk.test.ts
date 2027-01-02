import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Checkable, CopiedWorth, TradeStatFilter } from '../../../shared/poe2/trade'
import { readTradeStats, readUniqueRolls } from '../../../shared/poe2/trade'
import { ad, found, limitHeaders, openPretendSite, read } from './pretend-trade-site.test-support'
import realAnswer from './real-trade-answer.test-fixture.json'
import { askedToWait, readTradeLimits, saveTradeLimits } from './trade-limits'
import { createTradeSite, tradeSiteAddress } from './trade-site'
import { createTradeValueDesk, KEEP_BASE_MS, KEEP_ITEM_MS, STOP_MS } from './trade-value-desk'
import { readAsksSite, saveAsksSite } from './trade-value-setting'

const START = Date.parse('2030-01-01T12:00:00.000Z')
const HOUR = 3_600_000
const STATS = readTradeStats(
  '{ ["id"] = "explicit.stat_1", ["text"] = "# to maximum Life" }, { ["id"] = "fractured.stat_1", ["text"] = "# to maximum Life" }, { ["id"] = "explicit.stat_2", ["text"] = "# to maximum Mana" }'
)
const ring = (life: number, name = 'Doom Loop'): string =>
  `Item Class: Rings\nRarity: Rare\n${name}\nSapphire Ring\n--------\nItem Level: 75\n--------\n+${life} to maximum Life\n--------\nNote: ~b/o 5 exalted`
const UNIQUES = readUniqueRolls([
  '[[\nPretend Bond\nSapphire Ring\n+(40-60) to maximum Life\nCannot be Pretended\n]],[[\nPretend Still\nSapphire Ring\n+50 to maximum Life\n]]'
])
const unique = (life: number, name = 'Pretend Bond'): string =>
  ring(life, name).replace('Rare', 'Unique')
const PLAIN = 'Item Class: Rings\nRarity: Normal\nSapphire Ring\n--------\nItem Level: 80'
type Sent = { query: { stats: { filters: TradeStatFilter[] }[] } }
const RATES: Record<string, number> = { exalted: 1, divine: 200, chaos: 10 }

let site: Awaited<ReturnType<typeof openPretendSite>>
let folder: string
let clock: number
let waited: number[]

const open = (league = 'Pretend League') =>
  createTradeValueDesk({
    site: createTradeSite(site.address),
    league,
    stats: async () => STATS,
    uniques: async () => UNIQUES,
    inExalted: (currency) => RATES[currency] ?? null,
    hasOldRates: () => false,
    remember: () => readTradeLimits(folder, clock),
    save: (limits) => saveTradeLimits(folder, limits),
    now: () => clock,
    wait: async (ms) => {
      waited.push(ms)
      clock += ms
    }
  })
const copy = async (
  desk: ReturnType<typeof open>,
  text: string,
  signal = new AbortController().signal
): Promise<CopiedWorth[]> => {
  const told: CopiedWorth[] = []
  await desk.of(text, signal, (worth) => told.push(worth))
  return told
}
const last = async (desk: ReturnType<typeof open>, text: string) => (await copy(desk, text)).at(-1)

beforeEach(async () => {
  site = await openPretendSite()
  folder = await mkdtemp(join(tmpdir(), 'poe2-trade-'))
  clock = START
  waited = []
  site.replies.search = found(4, 37)
  site.replies.fetch = read(
    ad(0.7, 'exalted'),
    ad(0.8, 'exalted'),
    ad(1, 'exalted'),
    ad(1.1, 'exalted')
  )
})
afterEach(async () => {
  await site.close()
  await rm(folder, { recursive: true, force: true })
})

describe('one copied item', () => {
  it('is one search and one reading, with the range of what is asked', async () => {
    const told = await copy(open(), ring(100))
    expect(told.map(({ is }) => is)).toEqual(['looking', 'range'])
    expect(told[1]).toMatchObject({
      low: 0.7,
      high: 1.1,
      currency: 'exalted',
      total: 37,
      trust: 'medium',
      why: 'few-sellers',
      sellers: 4
    })
    expect(
      site.asked.map(({ method, path }) => [method, path.split('?')[0]!.slice(0, 40)])
    ).toEqual([
      ['POST', '/api/trade2/search/poe2/Pretend%20League'],
      ['GET', `/api/trade2/fetch/${'a'.repeat(22)}`]
    ])
    expect(site.asked[1]!.path).toMatch(/\?query=PretendSearch&realm=poe2$/)
  })

  it('is understood as the real site answers it, with its long name for a search', async () => {
    site.replies.search = realAnswer.search
    site.replies.fetch = realAnswer.fetch
    expect(realAnswer.search.body.id.length).toBeGreaterThan(100)
    // Four of the ten are bought at once, and those are the ones that count.
    expect(await last(open(), ring(100))).toMatchObject({
      is: 'range',
      low: 9,
      total: 180,
      currency: 'divine'
    })
    expect(site.asked[1]!.path).toContain(`?query=${realAnswer.search.body.id}&realm=poe2`)
  })

  it('takes nothing of the person: no cookie, no sign-in, an honest name and only the search', async () => {
    await copy(open(), ring(100, 'Secret Name'))
    for (const { headers } of site.asked) {
      expect(headers['user-agent']).toBe('PathOfNewbie')
      for (const name of ['cookie', 'authorization', 'referer', 'origin']) {
        expect(headers).not.toHaveProperty(name)
      }
    }
    expect(site.asked[0]!.body).toEqual({
      query: {
        status: { option: 'securable' },
        stats: [
          {
            type: 'count',
            value: { min: 1 },
            filters: [{ id: 'explicit.stat_1', value: { min: 85 } }]
          }
        ],
        filters: {
          type_filters: {
            filters: { category: { option: 'accessory.ring' }, rarity: { option: 'nonunique' } }
          },
          misc_filters: { filters: { corrupted: { option: 'false' } } },
          trade_filters: { filters: { collapse: { option: 'true' } } }
        }
      },
      sort: { price: 'asc' }
    })
  })

  it('sends back nothing of who sells', async () => {
    expect(JSON.stringify(await copy(open(), ring(100)))).not.toMatch(/Pretend#|token|whisper/)
  })

  it('is not asked for again for ten minutes, and a plain base for thirty', async () => {
    const desk = open()
    for (const [text, ms] of [
      [ring(100), KEEP_ITEM_MS],
      [PLAIN, KEEP_BASE_MS]
    ] as const) {
      site.asked.length = 0
      await copy(desk, text)
      clock += ms - 60_000
      expect((await copy(desk, text)).map(({ is }) => is)).toEqual(['range'])
      expect(site.asked).toHaveLength(2)
      clock += 2 * 60_000
      await copy(desk, text)
      expect(site.asked).toHaveLength(4)
      clock += HOUR
    }
  })

  it('that is unidentified is not looked for', async () => {
    const text = 'Item Class: Rings\nRarity: Rare\nSapphire Ring\n--------\nUnidentified'
    expect(await copy(open(), text)).toEqual([{ is: 'identify' }])
    expect(site.asked).toEqual([])
  })

  it.each([
    unique(50, 'Pretend Still'),
    unique(50, 'Nobody Knows'),
    unique(50)
      .replaceAll('Item Level', 'Nível do Item')
      .replace('+50 to maximum Life', '+50 de Vida'),
    'Item Class: Stackable Currency\nRarity: Currency\nExalted Orb\n--------\nStack Size: 2/20',
    'Gegenstandsklasse: Ringe\nSeltenheit: Selten\nA\nB\n--------\nx'
  ])('that is a coin, not in our file, or in another language, is not looked for', async (text) => {
    expect(await copy(open(), text)).toEqual([{ is: 'unasked' }])
    expect(site.asked).toEqual([])
  })
})

describe('a copied unique whose mods vary', () => {
  it('is one search by its name, its base and only what varies, and another roll is another', async () => {
    const desk = open()
    expect((await copy(desk, unique(58))).map(({ is }) => is)).toEqual(['looking', 'range'])
    expect(site.asked).toHaveLength(2)
    expect(site.asked[0]!.body).toMatchObject({
      query: {
        name: 'Pretend Bond',
        type: 'Sapphire Ring',
        stats: [{ filters: [{ id: 'explicit.stat_1', value: { min: 58 } }] }],
        filters: { type_filters: { filters: { rarity: { option: 'unique' } } } }
      }
    })
    await copy(desk, unique(58))
    expect(site.asked).toHaveLength(2)
    await copy(desk, unique(41))
    expect(site.asked).toHaveLength(4)
  })

  it('with few like it says so, after one wider search', async () => {
    site.replies.search = found(2)
    site.replies.fetch = read(ad(3, 'exalted'), ad(4, 'exalted'))
    expect(await last(open(), unique(50))).toMatchObject({
      is: 'range',
      trust: 'low',
      why: 'few-sellers'
    })
    expect(site.asked).toHaveLength(4)
  })

  it('obeys the same refusal as any other item', async () => {
    site.replies.search = { status: 403 }
    expect(await last(open(), unique(58))).toMatchObject({ is: 'stopped' })
    expect(await last(open(), unique(41))).toMatchObject({ is: 'stopped' })
    expect(await last(open(), ring(50))).toMatchObject({ is: 'stopped' })
    expect(site.asked).toHaveLength(1)
  })

  it('leaves out one ad far below the others', async () => {
    site.replies.fetch = read(...[0.1, 5, 6, 7].map((amount) => ad(amount, 'exalted')))
    expect(await last(open(), unique(58))).toMatchObject({ low: 5 })
  })
})

describe('a closer look', () => {
  const signal = new AbortController().signal
  const looked = async (desk: ReturnType<typeof open>, text: string) =>
    (await last(desk, text)) as Checkable
  const TWO = ring(100).replace(
    '+100 to maximum Life',
    '+100 to maximum Life\n+40% to Fire Resistance'
  )

  it('is one more search and one more reading, only when asked, and never twice', async () => {
    const desk = open()
    const first = await looked(desk, TWO)
    expect(first).toMatchObject({ is: 'range', canCheck: true, low: 0.7 })
    expect(site.asked).toHaveLength(2)
    site.replies.search = found(4, 12)
    site.replies.fetch = read(...[1.2, 1.3, 1.4, 1.4].map((amount) => ad(amount, 'exalted')))
    const both = await desk.closer(TWO, first, signal)
    expect(site.asked).toHaveLength(4)
    const least = (site.asked[2]!.body as Sent).query.stats.flatMap(({ filters }) =>
      filters.map(({ value }) => value?.min)
    )
    expect(least).toEqual([100, 40])
    expect(both).toMatchObject({ is: 'range', checked: { how: 'tighter' }, low: 1.2, total: 12 })
    expect(both).not.toHaveProperty('canCheck')
    expect(await desk.closer(TWO, both as Checkable, signal)).toBe(both)
    // Copied again, it is what both said.
    expect(await last(desk, TWO)).toEqual(both)
    expect(site.asked).toHaveLength(4)
  })

  it('says until when the site asks to wait, and keeps what was known', async () => {
    const desk = open()
    const first = await looked(desk, TWO)
    site.replies.search = { status: 429, headers: { 'Retry-After': '600' } }
    const refused = await desk.closer(TWO, first, signal)
    expect(refused).toMatchObject({ is: 'wait' })
    expect((refused as { until: number }).until).toBeGreaterThan(clock + 600_000)
    expect(await last(desk, TWO)).toEqual(first)
  })

  it('refused with the limit nearly used, promises no less than it will wait', async () => {
    site.replies.search = {
      status: 429,
      headers: { 'Retry-After': '10', ...limitHeaders('search', '4:10:0,14:60:0,29:300:0') }
    }
    const desk = open()
    const refused = (await last(desk, ring(100))) as { is: string; until: number }
    expect(refused.is).toBe('wait')
    expect(refused.until).toBeGreaterThan(clock + 60_000)
    expect(await last(desk, ring(50))).toMatchObject({ is: 'wait', until: refused.until })
    expect(site.asked).toHaveLength(1)
  })
})

describe('a filter the site does not take', () => {
  const REFUSED = { status: 400, body: { error: { code: 2, message: 'Invalid query' } } }
  const gem = 'Item Class: Skill Gems\nRarity: Gem\nPretend Bolt\n--------\nLevel: 19\nSockets: S S'
  type Misc = { query: { filters: { misc_filters: { filters: object } } } }
  const misc = (at: number) => (site.asked[at]!.body as Misc).query.filters.misc_filters.filters

  it('is one search for each copy: the next goes without it, and is never trusted', async () => {
    const desk = open()
    site.replies.search = REFUSED
    const mirrored = `${ring(100)}\n--------\nMirrored`
    expect(await last(desk, mirrored)).toMatchObject({ is: 'failed' })
    expect(site.asked).toHaveLength(1)
    expect(misc(0)).toHaveProperty('mirrored')
    site.replies.search = found(4, 37)
    const worth = await last(desk, mirrored)
    expect(worth).toMatchObject({ is: 'range', trust: 'low', why: 'unknown-mod' })
    expect(worth).not.toHaveProperty('sale')
    expect(misc(1)).toEqual({ corrupted: { option: 'false' } })
    // An item that never had it is as before.
    expect(await last(desk, ring(50))).toMatchObject({ trust: 'medium' })
  })

  it('that is the level of a gem leaves it without a value, and the site is not asked again', async () => {
    const desk = open()
    site.replies.search = REFUSED
    await copy(desk, gem)
    await copy(desk, gem)
    expect([misc(0), misc(1)]).toEqual([
      expect.objectContaining({ gem_sockets: { min: 2 } }),
      { gem_level: { min: 19 }, corrupted: { option: 'false' } }
    ])
    expect(await copy(desk, gem)).toEqual([{ is: 'unasked' }])
    expect(site.asked).toHaveLength(2)
  })
})

describe('what the site may answer', () => {
  it('nothing for sale: searches once more for less, says so, and reads nothing', async () => {
    site.replies.search = found(0)
    const desk = open()
    expect(await last(desk, ring(100))).toMatchObject({ is: 'none' })
    await copy(desk, ring(100))
    expect(site.asked).toHaveLength(2)
  })

  it('fewer than three, also in the second search: a weak value, and no third search', async () => {
    site.replies.search = found(2)
    site.replies.fetch = read(ad(3, 'exalted'), ad(4, 'exalted'))
    expect(await last(open(), ring(100))).toMatchObject({
      is: 'range',
      trust: 'low',
      why: 'few-sellers'
    })
    expect(site.asked).toHaveLength(4)
  })

  it('a currency nobody can convert is left out, and alone it is no value', async () => {
    const desk = open()
    site.replies.fetch = read(
      ad(1, 'pretend-coin'),
      ad(1, 'divine'),
      ad(210, 'exalted'),
      ad(25, 'chaos')
    )
    expect(await last(desk, ring(100))).toMatchObject({ low: 1, high: 1.25, currency: 'divine' })
    site.replies.fetch = read(ad(1, 'pretend-coin'))
    expect(await last(desk, ring(50))).toMatchObject({ is: 'no-price' })
  })

  it.each([
    ['not JSON', '{"id": '],
    ['another shape', { id: 7, result: 'x' }],
    ['no id that can be read', { id: 'Pretend', result: ['../x'], total: 1 }],
    ['more than any answer has', `{"id": "${'x'.repeat(3 * 1024 * 1024)}"}`],
    ['an id that would change the address', { id: '../../x', result: ['a'] }]
  ])('a crooked answer, %s: says it failed and does not insist', async (_what, body) => {
    site.replies.search = { body }
    const desk = open()
    expect(await last(desk, ring(100))).toMatchObject({ is: 'failed' })
    await copy(desk, ring(100))
    expect(site.asked).toHaveLength(1)
  })

  it('many from one person count as one', async () => {
    site.replies.fetch = read(
      ...[1, 1, 1].map((amount) => ad(amount, 'exalted', true, 'Pretend#same')),
      ad(5, 'exalted')
    )
    // Two people, one asking five times the other: that is no price.
    expect(await last(open(), ring(100))).toMatchObject({ is: 'unsure', lacks: [] })
  })

  it('late: gives up, and what it said of its limits still counts', async () => {
    site.replies.search = { status: 429, headers: { 'Retry-After': '600' }, hangs: true }
    const patient = createTradeSite(site.address, fetch, 200)
    const answer = await patient.search({} as never, 'Pretend League')
    expect(answer.is).toBe('too-many')
    site.replies.search = { hangs: true }
    expect(await patient.search({} as never, 'Pretend League')).toMatchObject({ is: 'failed' })
  })

  it('a wait longer than any: is not forgotten when the app is opened again', async () => {
    site.replies.search = { status: 429, headers: { 'Retry-After': '9'.repeat(400) } }
    await copy(open(), ring(100))
    clock += 24 * HOUR
    expect(await last(open(), ring(50))).toMatchObject({ is: 'wait' })
    expect(site.asked).toHaveLength(1)
  })

  it('crooked ads are left out one by one', async () => {
    site.replies.fetch = read(
      null,
      { listing: null },
      { listing: { price: { amount: '3', currency: 'exalted' } } },
      ad(-1, 'exalted'),
      ad(2, 'exalted')
    )
    expect(await last(open(), ring(100))).toMatchObject({ low: 2, high: 2, sellers: 1 })
  })

  it('a league it no longer knows: says so and asks no more, until the app has another', async () => {
    site.replies.search = {
      status: 400,
      body: { error: { code: 2, message: 'Unknown league provided' } }
    }
    expect(await last(open(), ring(100))).toMatchObject({ is: 'league' })
    expect(await last(open(), ring(50))).toMatchObject({ is: 'league' })
    expect(site.asked).toHaveLength(1)
    site.replies.search = found(4)
    clock += 10_000
    expect(await last(open('Next League'), ring(50))).toMatchObject({ is: 'range' })
  })

  it.each([
    ['a 403', { status: 403 }],
    ['a page that asks for a check', { headers: { 'Content-Type': 'text/html' }, body: '<html>' }],
    ['a check by Cloudflare', { status: 503, headers: { 'cf-mitigated': 'challenge' } }],
    ['a way to sign in', { status: 302, headers: { Location: '/login' } }]
  ])('%s: stops for hours, also after the app is opened again', async (_what, reply) => {
    site.replies.search = reply
    const refused = await last(open(), ring(100))
    expect(refused).toMatchObject({ is: 'stopped', until: START + STOP_MS })
    // What the button opens in the person's own browser.
    expect(refused).toHaveProperty('search.filters.type_filters')
    site.replies.search = found(4)
    clock += STOP_MS - 1
    expect(await last(open(), ring(50))).toMatchObject({ is: 'stopped' })
    expect(site.asked).toHaveLength(1)
    clock += 2
    expect(await last(open(), ring(50))).toMatchObject({ is: 'range' })
  })

  it('too many: waits what it asked and a little more, also after the app is opened again', async () => {
    site.replies.search = { status: 429, headers: { 'Retry-After': '600' } }
    expect(await last(open(), ring(100))).toMatchObject({ is: 'wait' })
    site.replies.search = found(4)
    clock += 600_000
    expect(await last(open(), ring(50))).toMatchObject({ is: 'wait' })
    expect(site.asked).toHaveLength(1)
    clock += 70_000
    expect(await last(open(), ring(50))).toMatchObject({ is: 'range' })
  })

  it('near its limit: stops before it, and what the reading said counts too', async () => {
    for (const of of ['search', 'fetch'] as const) {
      const reply = { ...site.replies[of], headers: limitHeaders(of, '3:10:0,13:60:0,27:300:0') }
      const before = site.replies[of]
      site.replies[of] = reply
      await copy(open(), ring(of === 'search' ? 100 : 60))
      const many = site.asked.length
      expect(await last(open(), ring(50))).toMatchObject({ is: 'wait' })
      expect(site.asked).toHaveLength(many)
      site.replies[of] = before
      clock += HOUR
    }
  })
})

it('asks one at a time, a few seconds apart, and lets go of the item left behind', async () => {
  const desk = open()
  const left = new AbortController()
  const first = copy(desk, ring(100), left.signal)
  const second = copy(desk, ring(50))
  left.abort()
  expect(await first).toEqual([])
  expect((await second).at(-1)).toMatchObject({ is: 'range' })
  await copy(desk, ring(20))
  expect(site.asked).toHaveLength(4)
  expect(site.mostTogether()).toBe(1)
  expect(waited).toHaveLength(1)
  expect(waited[0]).toBeGreaterThan(1000)
})

it('an item copied twice in a row goes on from the search already made', async () => {
  const desk = open()
  const left = new AbortController()
  const first = copy(desk, ring(100), left.signal)
  while (site.asked.length === 0) {
    await new Promise((done) => setImmediate(done))
  }
  left.abort()
  const second = copy(desk, ring(100))
  await first
  expect((await second).at(-1)).toMatchObject({ is: 'range' })
  expect(site.asked.filter(({ method }) => method === 'POST')).toHaveLength(1)
})

it('of many copied in a row looks for the last, and says it is waiting', async () => {
  const desk = open()
  await copy(desk, ring(10))
  site.asked.length = 0
  const signals = Array.from({ length: 10 }, () => new AbortController())
  const copies = signals.map((one, at) => {
    signals[at - 1]?.abort()
    return copy(desk, ring(20 + at * 10), one.signal)
  })
  const told = (await Promise.all(copies)).map((one) => one.map(({ is }) => is))
  // The second time it is told until when.
  expect(told.at(-1)).toEqual(['queued', 'queued', 'looking', 'range'])
  expect(site.asked).toHaveLength(2)
  expect(JSON.stringify(site.asked[0]!.body)).toContain('"min":93')
  expect(waited).toEqual([2000])
})

it('without the internet says it failed', async () => {
  await site.close()
  expect(await last(open(), ring(100))).toMatchObject({ is: 'failed' })
})

describe('the limits', () => {
  it('wait in seconds, until a date, and ten minutes when nothing is said', () => {
    const until = new Date(START + 100_000).toUTCString()
    for (const said of ['100', until]) {
      expect(askedToWait(new Headers({ 'retry-after': said }), START)).toBe(START + 115_000)
    }
    expect(askedToWait(new Headers(), START)).toBe(START + 665_000)
  })

  it('kept on the PC are only times and counts', async () => {
    await copy(open(), ring(100, 'Secret Name'))
    const kept = JSON.parse(await readFile(join(folder, 'poe2-trade-limits.json'), 'utf8'))
    expect(Object.keys(kept).toSorted()).toEqual([
      'read',
      'search',
      'seen',
      'stoppedUntil',
      'unknownLeague',
      'used'
    ])
    expect(JSON.stringify(kept)).not.toMatch(/secret|ring|life/i)
    expect(kept.unknownLeague).toBeNull()
  })
})

it('only an installed app asks the real site, and a hidden test copy asks nobody', () => {
  const real = 'https://www.pathofexile.com'
  const pretend = { POE2_PRETEND_TRADE_SITE: 'http://127.0.0.1:9000' }
  expect(tradeSiteAddress(true, pretend)).toBe(real)
  expect(tradeSiteAddress(false, pretend)).toBe('http://127.0.0.1:9000')
  expect(tradeSiteAddress(false, { POE2_PRETEND_TRADE_SITE: 'https://a.b' })).toBeNull()
  expect(tradeSiteAddress(false, { ORCA_BACKGROUND_LAUNCH: '1' })).toBeNull()
})

it('the choice is on and untold at first, is kept, and a damaged file counts as off', async () => {
  expect(await readAsksSite(folder)).toEqual({ on: true, told: 'no' })
  await saveAsksSite(folder, { on: false, told: 'closed' })
  expect(await readAsksSite(folder)).toEqual({ on: false, told: 'closed' })
  await saveAsksSite(folder, { on: true, told: 'shown' })
  expect(await readAsksSite(folder)).toEqual({ on: true, told: 'shown' })
  // Kept before there was a notice: the choice stays, and the person is told once.
  await writeFile(join(folder, 'poe2-trade-site.json'), '{"on":false}')
  expect(await readAsksSite(folder)).toEqual({ on: false, told: 'no' })
  await writeFile(join(folder, 'poe2-trade-site.json'), '{')
  expect(await readAsksSite(folder)).toEqual({ on: false, told: 'no' })
})
