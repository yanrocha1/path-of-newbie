import { describe, expect, it } from 'vitest'
import {
  buyingOrder,
  mayBegin,
  missingWith,
  runesFor,
  solveSet,
  sparesAt,
  whyNoSet,
  type SetOffer,
  type SetProblem
} from './gear-set'
import { NOTHING, type Tally } from './shopping-balance'
import type { ShopPlace } from './shop-places'

const offer = (
  place: ShopPlace,
  id: string,
  gives: Partial<Tally>,
  change: Partial<Omit<SetOffer, 'asks'>> & { asks?: Partial<Tally> } = {}
): SetOffer => ({
  cost: 5,
  strength: 0.5,
  ...change,
  place,
  id: `${place}/${id}`,
  gives: { ...NOTHING, ...gives },
  asks: { ...NOTHING, ...change.asks }
})
const problem = (offers: SetOffer[], change: Partial<SetProblem> = {}): SetProblem => ({
  places: [...new Set(offers.map(({ place }) => place))],
  offers,
  has: { ...NOTHING, fire: 40, cold: 40, lightning: 80, strength: 50 },
  asks: { ...NOTHING, fire: 75, cold: 75, lightning: 75, strength: 50 },
  slack: 5,
  budget: 100,
  ...change
})
const ids = (chosen: readonly SetOffer[]): string[] => chosen.map(({ id }) => id).toSorted()

/** Any fire with any cold closes, but for the strongest of all, which only goes with one other. */
const FIRE = [40, 41, 42, 43].map((fire) => offer('Boots', `fire${fire}`, { fire }))
const COLD = [40, 41, 42, 43].map((cold) => offer('Ring 1', `cold${cold}`, { cold }))

describe('the set', () => {
  it('closes together what no piece closes alone, with the slack, the attributes and the money', () => {
    const offers = [
      offer('Boots', 'short', { fire: 39 }, { strength: 1 }),
      offer('Boots', 'dear', { fire: 40 }, { strength: 1, cost: 99 }),
      offer('Boots', 'heavy', { fire: 40 }, { strength: 1, asks: { strength: 51 } }),
      offer('Boots', 'good', { fire: 40 }),
      offer('Ring 1', 'good', { cold: 40 })
    ]
    const found = solveSet(problem(offers))
    expect(found.map(({ chosen }) => ids(chosen))).toEqual([['Boots/good', 'Ring 1/good']])
    // What one piece asks for another may bring.
    const strong = offer('Ring 1', 'strong', { cold: 40, strength: 1 })
    const [first] = solveSet(problem([...offers.slice(2, 3), strong]))
    expect(ids(first!.chosen)).toEqual(['Boots/heavy', 'Ring 1/strong'])
  })

  it('is no set without enough Spirit', () => {
    const has = { ...NOTHING, fire: 80, cold: 80, lightning: 80, strength: 50, spirit: -30 }
    const amulets = [29, 30].map((spirit) => offer('Amulet', String(spirit), { spirit }))
    expect(solveSet(problem(amulets, { has })).map(({ chosen }) => ids(chosen))).toEqual([
      ['Amulet/30']
    ])
  })

  it('counts who else would do in each place with the rest as it is', () => {
    const all = problem([...FIRE, ...COLD, offer('Boots', 'dear', { fire: 60 }, { cost: 96 })])
    const chosen = [FIRE[0]!, COLD[0]!]
    expect(sparesAt(all, chosen, 'Boots')).toBe(3)
    expect(sparesAt(all, chosen, 'Ring 1')).toBe(3)
  })

  it('prefers one a little weaker that a sale does not undo', () => {
    const alone = [
      offer('Boots', 'alone', { fire: 30 }, { strength: 0.6 }),
      offer('Ring 1', 'alone', { cold: 40, fire: 10 }, { strength: 0.6 })
    ]
    const [first] = solveSet(problem([...FIRE, ...COLD, ...alone]))
    expect(ids(first!.chosen)).not.toContain('Boots/alone')
    expect(mayBegin(first!)).toBe(true)
  })

  it('may only begin when each piece has at least three that close', () => {
    const three = problem([...FIRE.slice(0, 3), ...COLD.slice(0, 3)])
    expect(mayBegin(solveSet(three)[0]!)).toBe(true)
    const two = problem([...FIRE.slice(0, 2), ...COLD.slice(0, 3)])
    expect(mayBegin(solveSet(two)[0]!)).toBe(false)
  })

  it('never takes the same item for two places, nor counts it as a substitute', () => {
    // Both searches for a ring give the same ones.
    const rings = [38, 39, 40, 41].map((both) => ({
      ...offer('Ring 1', '', { fire: both, cold: both }),
      id: `ring${both}`
    }))
    const twice = problem(
      [...rings, ...rings.map((one) => ({ ...one, place: 'Ring 2' as const }))],
      { has: { ...NOTHING, fire: 5, cold: 5, lightning: 80, strength: 50 } }
    )
    const found = solveSet(twice)
    expect(found.length).toBeGreaterThan(0)
    for (const { chosen, spares } of found) {
      expect(new Set(chosen.map(({ id }) => id)).size).toBe(2)
      expect(Math.max(...spares.values())).toBeLessThanOrEqual(2)
    }
    expect(
      solveSet({ ...twice, offers: twice.offers.filter(({ id }) => id === 'ring40') })
    ).toEqual([])
  })

  it('buys the rarest first, and the ring last among equals', () => {
    const boots = offer('Boots', 'a', {})
    const ring = offer('Ring 1', 'a', {})
    const helmet = offer('Helmet', 'a', {})
    const spares = new Map([
      ['Ring 1', 3],
      ['Boots', 3],
      ['Helmet', 2]
    ] as const)
    const order = buyingOrder({ chosen: [ring, boots, helmet], spares, cost: 0 })
    expect(order.map(({ place }) => place)).toEqual(['Helmet', 'Boots', 'Ring 1'])
  })

  it('finds the only one there is among many, and answers at once', () => {
    const places = ['Boots', 'Gloves', 'Helmet', 'Belt', 'Ring 1'] as const
    const offers = places.flatMap((place) =>
      Array.from({ length: 10 }, (_, at) =>
        offer(place, String(at), { fire: at, cold: 9 - at }, { cost: at, strength: at / 10 })
      )
    )
    // All five together bring 45 at most: 20 of one and 25 of the other leave a single way to share it.
    const tight = problem(offers, {
      has: { ...NOTHING, fire: 60, cold: 55, lightning: 80, strength: 50 }
    })
    const found = solveSet(tight)
    expect(found.length).toBeGreaterThan(0)
    for (const { chosen } of found) {
      expect(missingWith(tight, chosen)).toEqual([])
      expect(chosen.reduce((sum, { gives }) => sum + gives.fire, 0)).toBe(20)
    }
  })
})

it('says what is missing after a piece is gone, and why nothing closes', () => {
  const all = problem([...FIRE, ...COLD])
  expect(missingWith(all, [FIRE[0]!])).toEqual([{ need: 'cold', by: 40 }])
  const poor = problem([offer('Boots', 'a', { fire: 30 }, { cost: 60 }), ...COLD], { budget: 50 })
  expect(whyNoSet({ ...poor, places: [...poor.places, 'Belt'] })).toEqual({
    empty: ['Belt'],
    short: [{ need: 'fire', by: 10 }],
    over: 15
  })
})

describe('the runes that would close it', () => {
  const rune = (name: string, level: number, gives: Partial<Tally>) => ({
    name,
    level,
    gives: { ...NOTHING, ...gives }
  })
  const RUNES = [
    rune('Lesser Fire', 1, { fire: 10 }),
    rune('Fire', 30, { fire: 12 }),
    rune('Greater Fire', 60, { fire: 20 }),
    rune('Lesser Cold', 1, { cold: 10 })
  ]
  const free = [
    { slot: 'Weapon 1', count: 2 },
    { slot: 'Helmet', count: 1 },
    { slot: 'Body Armour', count: 2 }
  ]
  it('go in armour, never in a weapon, and only those of the level', () => {
    const lacks = [
      { need: 'fire', by: 14 },
      { need: 'cold', by: 9 }
    ] as const
    expect(runesFor(lacks, free, RUNES, 40)).toEqual([
      { slot: 'Helmet', name: 'Fire', need: 'fire' },
      { slot: 'Body Armour', name: 'Lesser Fire', need: 'fire' },
      { slot: 'Body Armour', name: 'Lesser Cold', need: 'cold' }
    ])
    expect(runesFor(lacks, free.slice(0, 2), RUNES, 40)).toBeNull()
    expect(runesFor([{ need: 'fire', by: 20 }], free.slice(0, 2), RUNES, 59)).toBeNull()
    expect(runesFor([{ need: 'fire', by: 20 }], free.slice(0, 2), RUNES, 60)).toHaveLength(1)
  })
})
