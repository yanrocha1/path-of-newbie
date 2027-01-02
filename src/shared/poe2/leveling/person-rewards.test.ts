import { expect, it } from 'vitest'
import { NO_MARKS, withAllTaken, type LevelingMarks } from './leveling-saved'
import { leftAt, personRewards } from './person-rewards'

const campaign = { act: 7, actNow: 7, area: 70, rewards: [] } as const
const at = (level: number, marks: LevelingMarks | null) =>
  personRewards({ campaign, character: { level } }, marks)
const MATCHED: LevelingMarks = {
  ...NO_MARKS,
  matched: ['fire', 'cold', 'lightning', 'spirit'],
  matchedAt: { level: 72, at: 1000 }
}

it('warns again of a bonus of after the campaign once they went on from where they matched', () => {
  const then = leftAt(at(72, MATCHED), 72)
  expect([then.fire, then.spirit]).toEqual([undefined, undefined])
  // Whoever improves the build is told to check in the game again.
  const later = leftAt(at(73, MATCHED), 73)
  expect(later).toMatchObject({ fire: 5, cold: 5, lightning: 5, spirit: 10 })
  // Not of the choices of the campaign: what they read then already had them.
  expect(leftAt(at(73, null), 73).fire).toBe(10)
  const taken = { ...MATCHED, steps: { 'bonus/fim-res': true, 'bonus/fim-spirit': true } }
  expect(leftAt(at(73, taken), 73).spirit).toBeUndefined()
})

it('counts none of the fixed bonuses for who said they did not take them all', () => {
  const no = at(80, withAllTaken(NO_MARKS, 80, false))
  expect(no.has).toEqual([])
  expect(no.assumed).toBeUndefined()
  // The screens invite them to match the game while something may be missing.
  expect(no.left).toMatchObject({ fire: 20, spirit: 110 })
  expect(at(80, withAllTaken(NO_MARKS, 80, true)).has.length).toBeGreaterThan(8)
  expect(at(80, null).assumed).toBe(true)
})
