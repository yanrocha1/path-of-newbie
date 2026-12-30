import { expect, it } from 'vitest'
import { normalizeEngineSnapshot } from '../engine/pob-engine-stats-normalize'
import { comparedNumbers, sameReading } from './swap-numbers'

const stats = (attributes: Record<string, number>) =>
  normalizeEngineSnapshot({ stats: { attributes, resources: { spiritUnreserved: 4 } } }).stats

it('takes only the same numbers for the same build', () => {
  expect(sameReading({ damage: 1_000_000 }, { damage: 1_000_099 })).toBe(false)
  expect(sameReading({ damage: 1_000_000 }, { damage: 1_000_001 })).toBe(false)
  expect(sameReading({ damage: 0.1 + 0.2 }, { damage: 0.3 })).toBe(true)
})

it('does not tell the damage of another skill as a change', () => {
  const hits = (mainSkill: string, combinedDps: number, fullDps = 0) => {
    const { phase, offence, ...rest } = stats({})
    return {
      ...rest,
      phase: { ...phase, mainSkill },
      offence: { ...offence, combinedDps, fullDps }
    }
  }
  const damage = (...of: Parameters<typeof comparedNumbers>): (number | null)[] => {
    const { before, after } = comparedNumbers(...of)
    return [before.damage, after.damage]
  }
  expect(damage(hits('Comet', 92), hits('Comet', 95), null)).toEqual([92, 95])
  expect(damage(hits('Comet', 92), hits('Fireball', 95), null)).toEqual([null, 95])
  // The damage of the whole build is the same thing whatever the main skill is.
  expect(damage(hits('Comet', 9, 92), hits('Fireball', 9, 95), null)).toEqual([92, 95])
})

it('compares an explosion with the attack that feeds it, whichever is the bigger', () => {
  const playing = (combinedDps: number, isShown: boolean) => {
    const { phase, offence, ...rest } = normalizeEngineSnapshot({
      stats: {
        offence: {
          herald: { name: 'Herald', source: 'Strike', decay: 108, increased: 1, scale: 1, isShown }
        }
      }
    }).stats
    const mainSkill = isShown ? 'Herald' : 'Strike'
    return { ...rest, phase: { ...phase, mainSkill }, offence: { ...offence, combinedDps } }
  }
  const explosion = playing(143, true)
  const attack = playing(3742, false)
  for (const [before, after] of [
    [explosion, attack],
    [attack, explosion]
  ] as const) {
    const compared = comparedNumbers(before, after, null)
    expect(compared.before.damage).toBe(before.offence.combinedDps)
    expect(compared.after.damage).toBe(after.offence.combinedDps)
    expect(compared.damage).toMatchObject({ is: 'estimate', skill: 'Herald' })
  }
  expect(comparedNumbers(attack, attack, null).damage).not.toHaveProperty('is')
})

it('never says nothing is missing when it does not know', () => {
  const before = stats({ str: 10, reqStr: 10, dex: 5, reqDex: 5, int: 5, reqInt: 5 })
  const after = stats({ str: 10, reqStr: 24, reqDex: 5, int: 5 })
  expect(comparedNumbers(before, after, null).lacks).toEqual({ str: 14, dex: null })
})
