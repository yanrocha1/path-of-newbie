import { expect, it } from 'vitest'
import { normalizeEngineSnapshot } from '../engine/pob-engine-stats-normalize'
import { comparedNumbers, feltGain, sameReading } from './swap-numbers'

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

const playing = (attack: number, damagePerSecond: number | null, attackSpeed = 1.2) => {
  const isShown = (damagePerSecond ?? 0) > attack
  const herald = {
    name: 'Herald of Chayula',
    source: 'Strike',
    decay: 108,
    increased: 1,
    scale: 1,
    attack,
    attackSkill: 'Strike',
    attackSpeed,
    damagePerSecond,
    isShown
  }
  const phase = { mainSkill: 'Strike' }
  const combinedDps = Math.max(attack, damagePerSecond ?? 0)
  // While the explosion is shown the speed is of its cycle.
  const speed = isShown ? 0.07 : attackSpeed
  const offence = { combinedDps, speed, ...(damagePerSecond !== null && { herald }) }
  return normalizeEngineSnapshot({ stats: { phase, offence } }).stats
}

it('gives the attack and the explosion each its own number, whichever is the bigger', () => {
  const now = playing(180, 179)
  const told = (then: typeof now) => {
    const { before, after, explosion, damage } = comparedNumbers(now, then, null)
    return [damage.skill, [before.damage, after.damage], explosion]
  }
  // The bigger one alone would say from 180 to 190.
  expect(told(playing(129, 190))).toEqual(['Strike', [180, 129], { before: 179, after: 190 }])
  expect(told(playing(200, null))).toEqual(['Strike', [180, 200], { before: 179, after: 0 }])
  const plain = playing(180, null)
  expect(comparedNumbers(plain, plain, null)).not.toHaveProperty('explosion')
})

it('tells the speed of the attack, whichever damage is the bigger', () => {
  const speed = (before: typeof now, after: typeof now) =>
    feltGain({ stats: before, watched: null }, { stats: after, watched: null }).speed
  const [now, exploding] = [playing(180, 179), playing(129, 190)]
  expect(speed(now, exploding)).toBe(0)
  expect(speed(exploding, now)).toBe(0)
  expect(speed(exploding, playing(180, 179, 0.6))).toBeCloseTo(-0.5, 9)
  expect(speed(playing(180, null), playing(180, null, 0.6))).toBeCloseTo(-0.5, 9)
})

it('never says nothing is missing when it does not know', () => {
  const before = stats({ str: 10, reqStr: 10, dex: 5, reqDex: 5, int: 5, reqInt: 5 })
  const after = stats({ str: 10, reqStr: 24, reqDex: 5, int: 5 })
  expect(comparedNumbers(before, after, null).lacks).toEqual({ str: 14, dex: null })
})
