import { describe, expect, it } from 'vitest'
import type { Poe2CheckUpFinding } from '../engine'
import { pieceWishes, type WishesTried, type WishTried } from './piece-wishes'

// Numbers the engine gave for two invented characters.

const mod = (line: string, more: Partial<WishTried> = {}): WishTried => ({
  key: line,
  side: 'suffix',
  lines: [line],
  gone: null,
  better: false,
  gain: {
    damage: 0,
    hits: null,
    toughness: 0,
    spiritUsed: 0,
    manaCost: null,
    minionToughness: null,
    area: 0,
    speed: 0
  },
  worse: [],
  lacks: null,
  mends: {},
  after: {},
  ...more
})
const gains = (part: Partial<WishTried['gain']>): Pick<WishTried, 'gain'> => ({
  gain: { ...mod('').gain, ...part }
})
const short = (element: 'fire' | 'cold' | 'lightning', now: number): Poe2CheckUpFinding => ({
  basis: 'missing',
  kind: 'resistance',
  element,
  now,
  cap: 75
})
const tried = (all: readonly WishTried[], more: Partial<WishesTried> = {}): WishesTried => ({
  before: { '=FireResist': 11, '=ColdResist': 0, '=Life': 212, '=EnergyShield': 0 },
  minion: false,
  room: { prefix: 3, suffix: 3 },
  seen: [],
  tried: all,
  ...more
})
const linesOf = (all: WishesTried, findings: readonly Poe2CheckUpFinding[] = []): string[] =>
  pieceWishes(all, findings).wishes.map(({ lines }) => lines[0]!)

describe('what to look for, level 14 Mercenary', () => {
  const STRENGTH = mod('+7 to Strength', { mends: { str: { was: 2, left: 0 } } })
  const ALL_THREE = mod('+3 to all Attributes', { mends: { str: { was: 2, left: 0 } } })
  const COLD = mod('+8% to Cold Resistance', { after: { '=ColdResist': 8 } })
  const FIRE = mod('+8% to Fire Resistance', { after: { '=FireResist': 19 } })
  const LIGHTNING = mod('Adds 2 to 21 Lightning Damage', {
    side: 'prefix',
    ...gains({ damage: 0.98 })
  })
  const findings = [short('fire', 11), short('cold', 0)]

  it('puts what does not work first, then the deepest hole, then damage', () => {
    expect(linesOf(tried([LIGHTNING, FIRE, COLD, STRENGTH]), findings)).toEqual([
      '+7 to Strength',
      '+8% to Cold Resistance',
      '+8% to Fire Resistance'
    ])
    expect(linesOf(tried([LIGHTNING, FIRE, STRENGTH]), findings)[2]).toBe(LIGHTNING.key)
  })

  it('says one need once', () => {
    expect(linesOf(tried([STRENGTH, ALL_THREE, LIGHTNING]))).toEqual([STRENGTH.key, LIGHTNING.key])
  })

  it('says how much of the hole it fills', () => {
    expect(pieceWishes(tried([COLD]), findings).wishes[0]!.gain).toEqual({
      is: 'number',
      what: ['cold'],
      minion: false,
      by: 8,
      short: 75
    })
  })

  it('only asks for what fits together in one piece', () => {
    const room = { prefix: 0, suffix: 1 }
    expect(linesOf(tried([LIGHTNING, FIRE, STRENGTH], { room }), findings)).toEqual([STRENGTH.key])
  })
})

describe('what to look for, level 94 Lich', () => {
  const SHIELD = mod('+39 to maximum Energy Shield', {
    side: 'prefix',
    after: { '=EnergyShield': 5079 },
    ...gains({ toughness: 0.0139 })
  })
  const full = { room: { prefix: 0, suffix: 0 }, before: { '=EnergyShield': 5000 } }

  it('never gives one thing to take another', () => {
    const inPlace = { ...SHIELD, gone: '+122 to maximum Mana' }
    const seen = ['+122 to maximum Mana']
    expect(pieceWishes(tried([{ ...inPlace, worse: ['Mana'] }], { ...full, seen }), [])).toEqual({
      status: 'costs',
      wishes: []
    })
    const lacks = { ...inPlace, lacks: { spirit: 30 } } as unknown as WishTried
    expect(pieceWishes(tried([lacks], { ...full, seen }), []).status).toBe('costs')
  })

  it('never takes a line whose effect the engine does not read', () => {
    const gone = 'Enemies you Curse are Hindered'
    const all = tried([{ ...SHIELD, gone }], full)
    expect(pieceWishes(all, [])).toEqual({ status: 'good', wishes: [] })
    expect(linesOf({ ...all, seen: [gone] })).toEqual([SHIELD.key])
  })

  it('says the piece is good when nothing helps enough', () => {
    const tiny = mod('+2 to maximum Life', { ...gains({ toughness: 0.004 }) })
    expect(pieceWishes(tried([tiny]), [])).toEqual({ status: 'good', wishes: [] })
  })
})

describe('a good line never gives its place for the piece to be called wanting', () => {
  const nothing = mod('').gain
  const inPlaceOf = (gone: string, damage: number, better = false): WishTried =>
    mod('+5 to Level of all Cold Spell Skills', { gone, better, gain: { ...nothing, damage } })
  const judged = (wish: WishTried, line: string, without: object) =>
    pieceWishes(
      tried([wish], {
        seen: [line],
        room: { prefix: 0, suffix: 0 },
        without: [{ line, gain: nothing, worse: [], lacks: null, after: {}, ...without }]
      }),
      []
    )

  it('nor one close to the usual number', () => {
    const line = '+32% to Cold Resistance'
    const found = judged(inPlaceOf(line, 0.2, true), line, {
      after: { '=ColdResist': -32 },
      value: 32,
      usual: { line: '+33% to Cold Resistance', value: 33 }
    })
    expect(found).toMatchObject({ gains: [], lines: [{ is: 'holds' }] })
    // Who lacks what it gives still hears of it.
    expect(found.wishes).toHaveLength(1)
  })

  it('nor one that gives much by itself, and one that gives next to nothing does', () => {
    const line = 'Gain 30% of Damage as Extra Cold Damage'
    const giving = (damage: number) =>
      judged(inPlaceOf(line, 0.25), line, {
        gain: { ...nothing, damage: -damage },
        after: { damage: 1 }
      })
    expect(giving(0.117)).toMatchObject({ gains: [], lines: [{ is: 'holds' }] })
    expect(giving(0.015)).toMatchObject({ gains: [{ instead: line }], lines: [{ is: 'weak' }] })
  })
})
