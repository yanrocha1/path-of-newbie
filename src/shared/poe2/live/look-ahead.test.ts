import { describe, expect, it } from 'vitest'
import type { Poe2BuildAsks } from '../engine'
import { lackIn, pointsToCome, spiritShortOf, whatToTurnOff } from './look-ahead'

const asks = (change: Partial<Poe2BuildAsks> = {}): Poe2BuildAsks => ({
  plain: true,
  gems: [],
  supports: [],
  pieces: [],
  points: [],
  has: { str: 20, dex: 20, int: 48, spirit: 30 },
  spiritAsked: 0,
  spiritOf: [],
  spiritToCome: 0,
  ...change
})
const gem = (name: string, ...steps: [number, number][]): Poe2BuildAsks['gems'][number] => ({
  name,
  from: steps[0]![0],
  steps: steps.map(([from, int]) => ({ from, str: 0, dex: 0, int }))
})
const keeps = (name: string, from: number, spirit: number, isGem = true) => ({
  name,
  from,
  spirit,
  isGem
})
const stage = (of: Poe2BuildAsks, level = 20, until: number | null = null) => ({
  key: 'a',
  level,
  until,
  asks: of
})
const at = (level: number, now: Poe2BuildAsks) => ({ level, has: now.has, now, plain: now.plain })

describe('lackIn', () => {
  const now = asks({ gems: [gem('Spark', [1, 10], [28, 45], [31, 62], [40, 90])] })

  it('says the nearest level that asks for more than the person has, and which gem', () => {
    expect(lackIn(stage(now), at(28, now))).toEqual({
      what: 'int',
      level: 31,
      need: 62,
      has: 48,
      by: { gem: 'Spark' }
    })
  })

  it('goes away once the person has it, and only the one after it is left', () => {
    const more = { ...at(28, now), has: { ...now.has, int: 62 } }
    expect(lackIn(stage(now), more)).toMatchObject({ level: 40, need: 90 })
    expect(lackIn(stage(now), { ...more, has: { ...now.has, int: 90 } })).toBeNull()
  })

  it('leaves to the next stage what comes after it begins', () => {
    expect(lackIn(stage(now, 20, 31), at(28, now))).toBeNull()
  })

  it('does not tell as new what is already asked today', () => {
    const short = asks({ gems: [gem('Spark', [20, 62]), gem('Comet', [31, 62])] })
    expect(lackIn(stage(short), at(28, short))).toBeNull()
  })

  it('counts 5 for each support of the colour', () => {
    const supports = Array.from({ length: 11 }, (_, i) => ({
      name: `S${i}`,
      from: i === 10 ? 32 : 1,
      attribute: 'int' as const
    }))
    const of = asks({ supports })
    expect(lackIn(stage(of), at(28, of))).toMatchObject({ level: 32, need: 55, by: null })
  })

  it('says nothing of attributes when something changes how they are asked', () => {
    const odd = { ...now, plain: false }
    expect(lackIn(stage(odd), at(28, odd))).toBeNull()
  })
})

describe('spirit', () => {
  const skills = [
    keeps('Herald of Ash', 10, 30),
    keeps('Grim Feast', 20, 60),
    keeps('A Ring', 1, 10, false)
  ]

  it('turns off the smallest one that is enough, and never what a piece grants', () => {
    expect(whatToTurnOff(skills, 25)).toEqual([{ name: 'Herald of Ash', spirit: 30 }])
    expect(whatToTurnOff(skills, 31)).toEqual([{ name: 'Grim Feast', spirit: 60 }])
    expect(whatToTurnOff(skills, 70)).toEqual([
      { name: 'Grim Feast', spirit: 60 },
      { name: 'Herald of Ash', spirit: 30 }
    ])
    expect(whatToTurnOff([skills[2]!], 5)).toEqual([])
  })

  it('counts only what the level of the person can use', () => {
    const of = asks({ spiritOf: skills, spiritAsked: 100 })
    expect(spiritShortOf(of, 40, 15)).toBeNull()
    expect(spiritShortOf(of, 40, 20)).toEqual({
      asked: 100,
      has: 40,
      off: [{ name: 'Grim Feast', spirit: 60 }],
      unsure: false
    })
    // Ten more may be theirs: only the other fifty are sure.
    expect(spiritShortOf(of, 40, 20, 10)).toMatchObject({ unsure: false, maybe: 10 })
  })
})

it('counts only the points of the build the person has not taken', () => {
  const points = [
    { id: 1, str: 0, dex: 0, int: 5 },
    { id: 2, str: 0, dex: 0, int: 5 },
    { id: 3, str: 5, dex: 0, int: 0 }
  ]
  expect(pointsToCome(asks({ points }), 'int', [1])).toEqual({ count: 1, gives: 5 })
  expect(pointsToCome(asks({ points }), 'int', null)).toBeNull()
})
