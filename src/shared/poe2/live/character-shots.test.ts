import { expect, it } from 'vitest'
import { comparedNumbers, joinedShots, type CharacterShot } from './character-shots'

const shot = (change: Partial<CharacterShot> = {}): CharacterShot => ({
  at: 0,
  why: 'level',
  level: 30,
  pieces: 3,
  numbers: {},
  damageOf: 'player',
  damageSkill: 'Comet',
  ...change
})

it('joins the old ones by each ten levels, and never grows without end', () => {
  let shots: readonly CharacterShot[] = []
  for (let level = 1; level <= 100; level += 1) {
    shots = joinedShots([...shots, shot({ level }), shot({ level, why: 'piece' })])
  }
  expect(shots.map(({ level }) => level)).toEqual([
    9, 19, 29, 39, 49, 59, 69, 79, 89, 96, 97, 97, 98, 98, 99, 99, 100, 100
  ])
})

it('compares at most six numbers, and only those known at both moments', () => {
  const all = { life: 1, shield: 0, damage: 5, fire: 1, cold: 1, lightning: 1, chaos: 1, mana: 1 }
  const before = shot({ numbers: all })
  const ids = (now: Partial<CharacterShot>): string[] =>
    comparedNumbers(before, shot({ numbers: all, ...now })).map(({ id }) => id)
  expect(ids({})).toEqual(['life', 'damage', 'fire', 'cold', 'lightning', 'chaos'])
  expect(ids({ numbers: { life: 2, mana: 3 } })).toEqual(['life', 'mana'])
  // The damage of the minions is no change of the player's own.
  expect(ids({ damageOf: 'minions' })).not.toContain('damage')
  // Nor is that of one skill of another's, or of one nobody knows.
  expect(ids({ damageSkill: 'Fireball' })).not.toContain('damage')
  expect(ids({ damageSkill: null })).not.toContain('damage')
  const { damageSkill: _, ...older } = before
  expect(comparedNumbers(older, older).map(({ id }) => id)).not.toContain('damage')
})
