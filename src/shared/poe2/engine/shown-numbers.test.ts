import { expect, it } from 'vitest'
import { normalizeEngineSnapshot } from '../../../main/poe2/engine/pob-engine-stats-normalize'
import { damageOfSame, numberFacts, shownDamageSkill, shownNumbers } from './shown-numbers'

const EXPLOSION = 'Herald of Chayula'

/** As the engine gives them: the main skill is the one played, whichever damage is shown. */
const played = (skill: string, attack: number, damagePerSecond: number | null) => {
  const isShown = (damagePerSecond ?? 0) > attack
  const herald = {
    name: EXPLOSION,
    source: skill,
    decay: 108,
    increased: 1,
    scale: 1,
    attack,
    attackSkill: skill,
    damagePerSecond,
    isShown
  }
  const { stats } = normalizeEngineSnapshot({
    stats: {
      phase: { mainSkill: skill },
      offence: {
        combinedDps: Math.max(attack, damagePerSecond ?? 0),
        ...(damagePerSecond !== null && { herald })
      }
    }
  })
  return {
    stats: shownNumbers(stats),
    damageSkill: shownDamageSkill(stats),
    facts: numberFacts(stats)
  }
}

it('names the damage shown, and not the skill played', () => {
  expect(played('Strike', 129, 190).damageSkill).toBe(EXPLOSION)
  expect(played('Strike', 180, 179).damageSkill).toBe('Strike')
})

it('puts beside the damage of the goal the one of that same skill today', () => {
  // The goal shows the explosion, and today the attack does more.
  expect(damageOfSame(EXPLOSION, played('Strike', 180, 143))).toEqual({ damage: 143 })
  // The goal shows the attack, and today the explosion does more.
  expect(damageOfSame('Strike', played('Strike', 129, 190))).toEqual({ damage: 129 })
  expect(damageOfSame('Strike', played('Strike', 180, 143))).toEqual({ damage: 180 })
})

it('names the damage of today when that skill has none', () => {
  expect(damageOfSame(EXPLOSION, played('Strike', 180, null))).toEqual({
    damage: 180,
    other: 'Strike'
  })
  expect(damageOfSame('Comet', played('Strike', 129, 190))).toEqual({
    damage: 190,
    other: EXPLOSION
  })
  expect(damageOfSame('Strike', played('Strike', 0, null))).toBeUndefined()
})
