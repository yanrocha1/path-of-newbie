import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { givenBy } from '../../../shared/poe2/copied-item/item-gives'
import type { WornPiece } from '../../../shared/poe2/live'
import type { ShoppingList, ShopPlace } from '../../../shared/poe2/shopping'
import { readTradeStats } from '../../../shared/poe2/trade'
import { readStatTexts, tradeOffersIn } from '../../../shared/poe2/trade-tools'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import type { MeasureShopper } from '../shopping/measure-shopper'
import { shoppingDesk } from '../shopping/shopping-desk'
import { POE2_SHOPPING_FILE, shoppingShelf } from '../shopping/shopping-shelf'
import {
  cold,
  fire,
  idOf,
  life,
  market,
  STATS_FILE,
  type PretendItem
} from '../trade-tools/pretend-market.test-support'
import { createTradeTools } from '../trade-tools/trade-tools'
import { openPretendSite } from '../trade-value/pretend-trade-site.test-support'
import { NO_LIMITS } from '../trade-value/trade-limits'
import { createTradeSite } from '../trade-value/trade-site'
import { createTradeTurns } from '../trade-value/trade-turns'
import type { RuneUse } from './engine-effects'
import { itemBaseReader } from './item-bases'
import { shoppingTool, type ShoppingTool } from './shopping-run'

const readBases = itemBaseReader(getPobEngineResourcePaths().pobRoot)
const START = Date.parse('2030-01-01T12:00:00Z')
let folder: string
let site: Awaited<ReturnType<typeof openPretendSite>>
let selling: PretendItem[]

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-shopping-'))
  site = await openPretendSite()
  selling = []
  const all = market(selling)
  Object.assign(site.replies, { search: all.search, fetch: all.fetch })
})
afterEach(async () => {
  await site.close()
  await rm(folder, { recursive: true, force: true, maxRetries: 5 })
})

const ring = (name: string, ...lines: string[]): string =>
  `Rarity: Rare\n${name}\nSapphire Ring\n--------\n${lines.join('\n')}`

/** An engine that only adds up what is on, with 40 of each resistance from nowhere. */
function open(
  worn: Partial<Record<ShopPlace, string>>,
  { level = 80, runes = [] as readonly RuneUse[], sockets = 0 } = {}
) {
  let clock = START
  const waits = { during: () => {} }
  const pieces: WornPiece[] = Object.entries(worn).map(([slot, text]) => ({
    slot: slot as WornPiece['slot'],
    text
  }))
  const measure: MeasureShopper = async ({ pieces: put, without = [] }) => {
    const on = new Map(pieces.map(({ slot, text }) => [slot as string, text]))
    without.forEach((place) => on.delete(place))
    put.forEach(({ place, text }) => on.set(place, text))
    const given = new Map(
      givenBy([...on.values()].flatMap((text) => text.split('\n'))).map((one) => [
        one.what,
        one.amount ?? 0
      ])
    )
    const resists = (what: 'fire' | 'cold' | 'lightning') => {
      const all = 40 + (given.get(what) ?? 0) + (what === 'lightning' ? 60 : 0)
      return { value: Math.min(75, all), overCap: Math.max(0, all - 75) }
    }
    return {
      chosen: {
        of: 'build',
        name: 'Pretend',
        isPenaltyUnknown: false,
        build: { character: { level }, source: { kind: 'code' }, sets: { items: [] } }
      },
      measured: {
        worn: new Set(on.keys()),
        penalty: 60,
        chaosImmune: false,
        emptyRunes: sockets ? [{ slot: 'Helmet', count: sockets }] : [],
        stats: {
          phase: { mainSkill: 'Pretend Bolt' },
          resources: { life: 1000 + (given.get('life') ?? 0), spiritUnreserved: 0 },
          attributes: { str: 90, dex: 90, int: 90, reqStr: 0, reqDex: 0, reqInt: 0 },
          defences: {},
          offence: { fullDps: 5000, combinedDps: 5000 },
          resistances: {
            fire: resists('fire'),
            cold: resists('cold'),
            lightning: resists('lightning'),
            chaos: { value: 0 }
          }
        }
      }
    } as never
  }
  const turns = createTradeTurns({
    site: createTradeSite(site.address),
    league: 'Pretend League',
    remember: async () => NO_LIMITS,
    save: async () => {},
    now: () => clock,
    wait: async (ms) => {
      clock += ms
      waits.during()
    }
  })
  const trade = createTradeTools({
    turns,
    stats: async () => readTradeStats(STATS_FILE),
    texts: async () => readStatTexts(STATS_FILE),
    uniques: async () => new Map(),
    inExalted: (one) => ({ exalted: 1, divine: 200 })[one] ?? null,
    value: { askedByAi: async () => null }
  })
  const engine = { isDown: false }
  const desk = shoppingDesk({
    shelf: shoppingShelf(async () => folder),
    folder: async () => folder,
    measure: async (...asked) => {
      if (engine.isDown) {
        throw new Error('The engine is closing')
      }
      return measure(...asked)
    },
    worn: async () => pieces,
    gone: trade.market.drop,
    changed: () => {}
  })
  const parts = {
    desk,
    measure,
    person: async () => ({ own: { level } }) as never,
    build: async () => null,
    inExalted: (one: string) => ({ exalted: 1, divine: 200 })[one] ?? null,
    priceOf: () => null,
    market: () => trade.market,
    bases: readBases,
    runes: async () => runes,
    now: () => clock
  }
  const ask = async (
    tool: ShoppingTool,
    args: object = {},
    signal = AbortSignal.timeout(20_000)
  ): Promise<string> => {
    try {
      return await shoppingTool(tool, parts, { ...args }, signal)
    } catch (error) {
      return `REFUSED ${(error as Error).message}`
    }
  }
  /** What the AI looks for; the site is given time between two searches. */
  const find = async (args: object, since = 60_000): Promise<string> => {
    clock += since
    return (await trade('find_items_for_sale', { currency: 'divine', ...args })).text
  }
  const kept = async (): Promise<ShoppingList> =>
    JSON.parse(await readFile(path.join(folder, POE2_SHOPPING_FILE), 'utf8')) as ShoppingList
  return { ask, find, kept, desk, pieces, engine, waits, now: () => clock }
}
const planned = (place: ShopPlace, change: object = {}) => ({
  place,
  what: 'ring',
  why: 'life',
  old: 'sell',
  most: 10,
  ...change
})
const asksOfSite = (): number => site.asked.length

const OLD = ring('Old Loop', '+45% to Fire Resistance', '+45% to Cold Resistance')

describe('one piece at a time', () => {
  it('plans without the site, then gives one that fits, and the money follows what the player says', async () => {
    selling.push({
      id: idOf(1),
      name: 'New Loop',
      lines: [life(80), fire(50), cold(46)],
      amount: 4
    })
    const { ask, find, kept } = open({ 'Ring 1': OLD })
    expect(await ask('plan_shopping', { pieces: [planned('Ring 1')] })).toMatch(/^REFUSED.*"has"/)
    await ask('plan_shopping', { has: 20, currency: 'divine', pieces: [planned('Ring 1')] })
    expect(asksOfSite()).toBe(0)

    const reference = /item-\d+/.exec(await find({ piece: 'ring' }))?.[0]
    const text = await ask('pick_piece', { place: 'Ring 1', reference })
    expect(tradeOffersIn(text)).toMatchObject([{ title: 'New Loop, Sapphire Ring', amount: 4 }])
    expect((await kept()).pieces[0]).toMatchObject({
      status: 'waiting',
      offer: { name: 'New Loop', cost: 4, before: { life: 1000 }, after: { life: 1080 } }
    })
    // Who sells it is only in memory.
    expect(JSON.stringify(await kept())).not.toMatch(/Secret/)

    const bought = await ask('mark_piece', { place: 'Ring 1', as: 'bought', paid: 5 })
    expect(bought).toContain('spent 5, left 15')
    expect(await ask('see_shopping')).toContain('left 15')
  })

  it('takes a cheaper one as good, but not one that would break a resistance', async () => {
    const asked = { piece: 'ring', lines: ['+# to maximum Life'], max_price: 10 }
    const pick = async (cheaper: PretendItem) => {
      selling.splice(0, Infinity, cheaper, {
        id: idOf(1),
        name: 'Dear Loop',
        lines: [life(80), fire(50), cold(46)],
        amount: 10
      })
      const { ask, find } = open({ 'Ring 1': OLD })
      await ask('plan_shopping', { has: 20, currency: 'divine', pieces: [planned('Ring 1')] })
      const reference = /(item-\d+): Dear/.exec(await find(asked))?.[1]
      return ask('pick_piece', { place: 'Ring 1', reference })
    }
    const half = { id: idOf(2), name: 'Half Loop', amount: 5 }
    const good = await pick({ ...half, lines: [life(85), fire(50), cold(50)] })
    expect(tradeOffersIn(good)).toMatchObject([{ title: 'Half Loop, Sapphire Ring', amount: 5 }])
    const bad = await pick({ ...half, lines: [life(85), fire(50)] })
    expect(tradeOffersIn(bad)).toMatchObject([{ title: 'Dear Loop, Sapphire Ring', amount: 10 }])
    expect(bad).toContain('costs 5 divine, but does not fit this player')
  })

  it('goes back to the chosen one when the cheaper was sold meanwhile', async () => {
    const lines = [life(80), fire(50), cold(46)]
    const cheap = { id: idOf(2), name: 'Half Loop', lines, amount: 5 }
    selling.push({ id: idOf(1), name: 'Dear Loop', lines, amount: 10 }, cheap)
    const { ask, find, waits } = open({ 'Ring 1': OLD })
    await ask('plan_shopping', { has: 20, currency: 'divine', pieces: [planned('Ring 1')] })
    const asked = { piece: 'ring', lines: ['+# to maximum Life'], max_price: 10 }
    const reference = /(item-\d+): Dear/.exec(await find(asked))?.[1]
    const { fetch } = site.replies
    let reads = 0
    site.replies.fetch = (one) => {
      reads += 1
      const answer = typeof fetch === 'function' ? fetch(one) : fetch
      if (reads === 1) {
        selling.splice(selling.indexOf(cheap), 1)
      }
      return answer
    }
    waits.during = () => {}
    const text = await ask('pick_piece', { place: 'Ring 1', reference })
    expect(tradeOffersIn(text)).toMatchObject([{ title: 'Dear Loop, Sapphire Ring', amount: 10 }])
  })

  it('has the count again when the app opens, even if it closed in the middle of one', async () => {
    const { ask, kept, desk, engine } = open({ 'Ring 1': OLD })
    engine.isDown = true
    await ask('plan_shopping', { has: 20, currency: 'divine', pieces: [planned('Ring 1')] })
    expect((await kept()).balance).toBeNull()
    engine.isDown = false
    await desk.open()
    await vi.waitFor(async () => expect((await kept()).balance?.has.fire).toBe(85))
    engine.isDown = true
    await desk.recount(folder, AbortSignal.timeout(1000), true)
    expect((await kept()).balance?.has.fire).toBe(85)
  })

  it('never puts the same item in two places', async () => {
    selling.push({ id: idOf(1), lines: [life(90), fire(50), cold(50)], amount: 1 })
    const { ask, find } = open({ 'Ring 1': OLD, 'Ring 2': OLD })
    const pieces = [planned('Ring 1'), planned('Ring 2')]
    await ask('plan_shopping', { has: 20, currency: 'divine', pieces })
    const reference = /item-\d+/.exec(await find({ piece: 'ring' }))?.[0]
    expect(tradeOffersIn(await ask('pick_piece', { place: 'Ring 1', reference }))).toHaveLength(1)
    expect(await ask('pick_piece', { place: 'Ring 2', reference })).toMatch(
      /^REFUSED.*another place/
    )
  })

  it('refuses what breaks a resistance, costs too much, or is for a higher level', async () => {
    selling.push(
      { id: idOf(1), lines: [life(90), fire(50)], amount: 1 },
      { id: idOf(2), lines: [life(90), fire(50), cold(50)], amount: 11 },
      { id: idOf(3), lines: [life(90), fire(50), cold(50)], amount: 2, level: 81 }
    )
    const { ask, find, kept } = open({ 'Ring 1': OLD })
    await ask('plan_shopping', { has: 20, currency: 'divine', pieces: [planned('Ring 1')] })
    const text = await find({ piece: 'ring' })
    const at = (amount: number) => new RegExp(`(item-\\d+): .*\\n  price ${amount} `).exec(text)![1]
    const pick = (amount: number) => ask('pick_piece', { place: 'Ring 1', reference: at(amount) })
    expect(await pick(1)).toMatch(/^REFUSED With it the character would be short of 35 cold/)
    expect(await pick(11)).toMatch(/^REFUSED It costs more than the most/)
    expect(await pick(2)).toMatch(/^REFUSED It asks for level 81/)
    expect(await ask('pick_piece', { place: 'Ring 1', reference: 'item-99' })).toMatch(/^REFUSED/)
    expect((await kept()).pieces[0]?.status).toBe('planned')
  })
})

describe('a set', () => {
  const PIECES = [planned('Ring 1', { in_set: true }), planned('Ring 2', { in_set: true })]
  /** Rings of fire for one place and of cold for the other, by their lines. */
  const stock = (many: number): void => {
    for (let at = 0; at < many; at += 1) {
      selling.push(
        { id: idOf(10 + at), name: `Fire ${at}`, lines: [life(60 + at), fire(40 + at)], amount: 2 },
        { id: idOf(30 + at), name: `Cold ${at}`, lines: [life(60 + at), cold(40 + at)], amount: 2 }
      )
    }
  }
  const look = async ({ find }: Pick<ReturnType<typeof open>, 'find'>): Promise<void> => {
    await find({ piece: 'ring', lines: [{ line: '+#% to Fire Resistance' }], for_place: 'Ring 1' })
    await find({ piece: 'ring', lines: [{ line: '+#% to Cold Resistance' }], for_place: 'Ring 2' })
  }
  const begin = async (many: number, options?: Parameters<typeof open>[1]) => {
    stock(many)
    const shop = open({ 'Ring 1': OLD, 'Ring 2': OLD }, options)
    await shop.ask('plan_shopping', { has: 20, currency: 'divine', pieces: PIECES })
    await look(shop)
    return shop
  }

  it('is chosen in the app, read once, and given in order with how many would do instead', async () => {
    const { ask, kept } = await begin(4)
    const before = asksOfSite()
    const text = await ask('choose_set')
    expect(tradeOffersIn(text)).toHaveLength(2)
    expect(asksOfSite() - before).toBe(1)
    expect(site.asked.at(-1)?.path.split('/fetch/')[1]?.split('?')[0]?.split(',')).toHaveLength(2)
    const { pieces, balance } = await kept()
    expect(pieces.map(({ status, spares }) => [status, spares])).toEqual([
      ['waiting', 3],
      ['waiting', 3]
    ])
    expect(balance?.has.fire).toBeGreaterThanOrEqual(80)
    expect(balance?.has.cold).toBeGreaterThanOrEqual(80)
    // The AI never sees the others, so it cannot list them.
    expect(text.match(/Fire \d/g)?.every((name) => name === 'Fire 3')).toBe(true)
  })

  it('never begins with fewer than three for each place, and says which', async () => {
    const { ask, kept } = await begin(2)
    const text = await ask('choose_set')
    expect(text).toContain('it may not begin')
    expect(tradeOffersIn(text)).toEqual([])
    expect((await kept()).pieces.every(({ status }) => status === 'planned')).toBe(true)
  })

  it('leaves ten seconds between what it asks the site, whoever is quick', async () => {
    stock(4)
    const shop = open({ 'Ring 1': OLD, 'Ring 2': OLD })
    const at: number[] = []
    const { search, fetch } = site.replies
    Object.assign(site.replies, {
      search: (asked: never) => (at.push(shop.now()), (search as (one: never) => never)(asked)),
      fetch: (asked: never) => (at.push(shop.now()), (fetch as (one: never) => never)(asked))
    })
    await shop.ask('plan_shopping', { has: 20, currency: 'divine', pieces: PIECES })
    const fires = { piece: 'ring', lines: [{ line: '+#% to Fire Resistance' }] }
    await shop.find({ ...fires, for_place: 'Ring 1' })
    const colds = { piece: 'ring', lines: [{ line: '+#% to Cold Resistance' }] }
    await shop.find({ ...colds, for_place: 'Ring 2' }, 1000)
    expect(tradeOffersIn(await shop.ask('choose_set'))).toHaveLength(2)
    // Each look is a search and the reading of what it found, and the last one reads the set again.
    expect(at).toHaveLength(5)
    const pauses = at.slice(1).map((one, before) => one - at[before]!)
    expect(Math.min(...pauses)).toBeGreaterThanOrEqual(10_000)
    // Nor is the person left waiting for more than that.
    expect(at.at(-1)! - at[0]!).toBeLessThanOrEqual(45_000)
  })

  it('asks the site nothing more after Stop, and gives no link behind it', async () => {
    const shop = await begin(4)
    const before = asksOfSite()
    const stop = new AbortController()
    shop.waits.during = () => stop.abort(new Error('Stop'))
    expect(tradeOffersIn(await shop.ask('choose_set', {}, stop.signal))).toEqual([])
    expect(asksOfSite()).toBe(before)
    expect((await shop.kept()).pieces.every(({ status }) => status === 'planned')).toBe(true)
  })

  it('has to look at every place first, and is never bought one by one', async () => {
    stock(4)
    const { ask, find } = open({ 'Ring 1': OLD })
    await ask('plan_shopping', { has: 20, currency: 'divine', pieces: PIECES })
    expect(await ask('choose_set')).toMatch(/^REFUSED First look once.*Ring 1, Ring 2/)
    const reference = /item-\d+/.exec(await find({ piece: 'ring' }))?.[0]
    expect(await ask('pick_piece', { place: 'Ring 1', reference })).toMatch(/^REFUSED.*the set/)
  })

  it('goes on around what was bought when another is sold, and warns before the last options', async () => {
    const { ask, kept } = await begin(4)
    await ask('choose_set')
    await ask('mark_piece', { place: 'Ring 1', as: 'bought' })
    const gone = await ask('mark_piece', { place: 'Ring 2', as: 'gone' })
    // Forty come from nowhere and the goal is 75.
    expect(gone).toContain('has to bring, together, 35 cold')
    const again = await ask('choose_set')
    expect(tradeOffersIn(again)).toHaveLength(1)
    const [first, second] = (await kept()).pieces.toSorted((a, b) => a.place.localeCompare(b.place))
    expect(first).toMatchObject({ status: 'bought', offer: { name: 'Fire 3' } })
    // The one that is gone does not come back.
    expect(second).toMatchObject({ status: 'waiting', offer: { name: 'Cold 2' }, spares: 2 })

    await ask('mark_piece', { place: 'Ring 2', as: 'gone' })
    const warned = await ask('choose_set')
    expect(warned).toContain('Ring 2 has only 2 that would still do')
    expect(tradeOffersIn(warned)).toEqual([])
    expect(tradeOffersIn(await ask('choose_set', { go_on: true }))).toHaveLength(1)
  })

  it('takes another when one was sold since', async () => {
    const { ask, kept } = await begin(5)
    selling.splice(
      selling.findIndex(({ name }) => name === 'Fire 4'),
      1
    )
    expect(tradeOffersIn(await ask('choose_set'))).toHaveLength(2)
    expect((await kept()).pieces[0]?.offer?.name).toBe('Fire 3')
  })

  it('gives the best set found when what it chose keeps selling until the time is over', async () => {
    const { ask, kept } = await begin(6)
    const { fetch } = site.replies
    let reads = 0
    Object.assign(site.replies, {
      fetch: (asked: never) => {
        reads += 1
        const best = selling.findLast(({ name }) => name?.startsWith('Fire'))!
        selling.splice(selling.indexOf(best), 1)
        return (fetch as (one: never) => never)(asked)
      }
    })
    const text = await ask('choose_set')
    expect(reads).toBe(2)
    expect(text).toContain(
      'no time to see again on the site that these are still for sale: Ring 1.'
    )
    expect(tradeOffersIn(text)).toHaveLength(2)
    expect((await kept()).pieces.map(({ offer }) => offer?.name)).toEqual(['Fire 3', 'Cold 5'])
  })

  it('gives two different rings when both places were searched alike', async () => {
    for (let at = 0; at < 5; at += 1) {
      const lines = [life(60 + at), fire(20 + at), cold(20 + at)]
      selling.push({ id: idOf(10 + at), name: `Both ${at}`, lines, amount: 2 })
    }
    const { ask, find, kept } = open({ 'Ring 1': OLD, 'Ring 2': OLD })
    await ask('plan_shopping', { has: 20, currency: 'divine', pieces: PIECES })
    await find({ piece: 'ring', for_place: 'Ring 1' })
    await find({ piece: 'ring', for_place: 'Ring 2' })
    expect(tradeOffersIn(await ask('choose_set'))).toHaveLength(2)
    const { pieces } = await kept()
    expect(new Set(pieces.map(({ offer }) => offer?.id)).size).toBe(2)
    expect(pieces.map(({ spares }) => spares)).toEqual([3, 3])

    // Nor the one they already have, when the other is looked for again.
    await ask('mark_piece', { place: 'Ring 1', as: 'bought' })
    await ask('mark_piece', { place: 'Ring 2', as: 'gone' })
    expect(tradeOffersIn(await ask('choose_set'))).toHaveLength(1)
    const [mine, other] = (await kept()).pieces.toSorted((a, b) => a.place.localeCompare(b.place))
    expect(other?.offer?.id).not.toBe(mine?.offer?.id)
  })

  it('leaves out what the engine does not know, instead of giving up on the whole set', async () => {
    const odd = { base: 'Pretend Loop Ring', lines: [life(99), fire(60)], amount: 1 }
    selling.push({ id: idOf(50), name: 'Odd', ...odd })
    const { ask, kept } = await begin(4)
    expect(tradeOffersIn(await ask('choose_set'))).toHaveLength(2)
    expect((await kept()).pieces[0]).toMatchObject({ offer: { name: 'Fire 3' }, spares: 3 })
  })

  it('gives nothing when the site shows none of them', async () => {
    const { ask } = await begin(4)
    selling.splice(0)
    const text = await ask('choose_set')
    expect(text).toContain('cannot tell whether they are sold')
    expect(tradeOffersIn(text)).toEqual([])
  })

  it('says to keep the old piece on until the rest arrives', async () => {
    stock(4)
    const shop = open({ 'Ring 1': OLD })
    await shop.ask('plan_shopping', { has: 20, currency: 'divine', pieces: PIECES })
    await look(shop)
    await shop.ask('choose_set')
    await shop.ask('mark_piece', { place: 'Ring 1', as: 'bought' })
    expect((await shop.kept()).pieces.find(({ place }) => place === 'Ring 1')?.mayWear).toBe(false)
    await shop.ask('mark_piece', { place: 'Ring 2', as: 'bought' })
    expect((await shop.kept()).pieces.map(({ mayWear }) => mayWear)).toEqual([true, true])
  })

  it('says the runes that would close it, for the free sockets and the level of the player', async () => {
    const runes = [
      {
        name: 'Cold Rune',
        type: 'Rune',
        place: 'armour',
        level: 1,
        lines: ['+12% to Cold Resistance']
      },
      {
        name: 'Far Rune',
        type: 'Rune',
        place: 'armour',
        level: 90,
        lines: ['+30% to Cold Resistance']
      },
      {
        name: 'Cold Rune',
        type: 'Rune',
        place: 'weapon',
        level: 1,
        lines: ['Adds 1 to 2 Cold Damage']
      }
    ]
    for (let at = 0; at < 4; at += 1) {
      selling.push(
        { id: idOf(10 + at), lines: [fire(40 + at)], amount: 2 },
        { id: idOf(30 + at), lines: [cold(30)], amount: 2 }
      )
    }
    const shop = open({}, { runes, sockets: 1 })
    await shop.ask('plan_shopping', { has: 20, currency: 'divine', pieces: PIECES })
    await look(shop)
    const text = await shop.ask('choose_set')
    expect(text).toContain('Cold Rune in the free socket of Helmet')
    expect(text).not.toContain('Far Rune')
    expect(tradeOffersIn(text)).toEqual([])
  })
})
