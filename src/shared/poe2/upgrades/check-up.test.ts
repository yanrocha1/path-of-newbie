import { describe, expect, it } from 'vitest'
import type { Poe2CheckUpFacts } from '../engine/check-up'
import { checkUp } from './check-up'

const full = { now: 75, cap: 75 }
const enough = { now: 100, need: 100 }

const FINE: Poe2CheckUpFacts = {
  level: 90,
  resistances: { fire: full, cold: full, lightning: full, chaos: full },
  resistancePenalty: 60,
  campaign: false,
  rewards: { anyTaken: true, spirit: 0, fire: 0, cold: 0, lightning: 0 },
  chaosImmune: false,
  attributes: { str: enough, dex: enough, int: enough },
  spiritLeft: 0,
  emptySlots: [],
  emptyRunes: [],
  boots: { name: 'Boots', unique: false, now: 30, best: 35, common: 30 },
  charms: { worn: 2, limit: 2 },
  thaws: true,
  mana: { pool: 500, spent: 0, back: 20 }
}
const kindsOf = (facts: Partial<Poe2CheckUpFacts>): string[] =>
  checkUp({ ...FINE, ...facts }).map(({ basis, kind }) => `${basis} ${kind}`)

describe('checkUp', () => {
  it('has nothing to say about a build that lacks nothing', () => {
    expect(checkUp(FINE)).toEqual([])
  })

  it('starts with what does not work, and leaves opinions for the end', () => {
    expect(
      kindsOf({
        thaws: false,
        boots: { name: 'Boots', unique: false, now: 10, best: 35, common: 30 },
        emptySlots: ['Belt'],
        resistances: {
          ...FINE.resistances,
          cold: { now: 60, cap: 75 },
          chaos: { now: 20, cap: 75 }
        },
        attributes: { ...FINE.attributes, dex: { now: 92, need: 100 } }
      })
    ).toEqual([
      'broken attribute',
      'missing resistance',
      'missing empty-slot',
      'advice resistance',
      'advice slow-boots',
      'advice freeze'
    ])
  })

  it('does not call a campaign reward the file leaves out a lack', () => {
    const rewards = { anyTaken: false, spirit: 110, fire: 15, cold: 15, lightning: 15 }
    const lightning = (now: number) => ({ ...FINE.resistances, lightning: { now, cap: 75 } })
    const lacks = { spiritLeft: -60, resistances: lightning(68) }
    expect(kindsOf({ ...lacks, rewards })).toEqual(['unsure spirit', 'unsure resistance'])
    expect(kindsOf({ ...lacks, rewards: { ...rewards, anyTaken: true } })).toEqual([
      'broken spirit',
      'missing resistance'
    ])
    expect(kindsOf({ spiritLeft: -120, resistances: lightning(50), rewards })).toEqual([
      'broken spirit',
      'missing resistance'
    ])
  })

  it('says of the Spirit what is asked, what there is and what to turn off', () => {
    const skills = [
      { name: 'Herald of Ash', from: 14, spirit: 30, isGem: true },
      { name: 'Grim Feast', from: 14, spirit: 60, isGem: true }
    ]
    const [short] = checkUp({
      ...FINE,
      spiritLeft: -30,
      spirit: { asked: 90, has: 60, skills }
    })
    expect(short).toMatchObject({
      kind: 'spirit',
      fit: { asked: 90, has: 60, off: [{ name: 'Herald of Ash', spirit: 30 }] }
    })
  })

  it('only presses for resistance during the campaign when it is below zero', () => {
    const resistances = {
      ...FINE.resistances,
      fire: { now: 20, cap: 75 },
      cold: { now: -5, cap: 75 }
    }
    expect(kindsOf({ campaign: true, resistances })).toEqual([
      'missing resistance',
      'advice resistance'
    ])
  })

  it('says nothing about chaos resistance to who chaos damage does not hurt', () => {
    const resistances = { ...FINE.resistances, chaos: { now: -60, cap: 75 } }
    expect(kindsOf({ resistances })).toEqual(['missing resistance'])
    expect(kindsOf({ resistances, chaosImmune: true })).toEqual([])
  })
})
