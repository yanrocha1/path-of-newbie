import { expect, it } from 'vitest'
import { NO_MARKS, withAllTaken, withRestTaken, type LevelingMarks } from './leveling-saved'
import { rewardOf } from './match-ways'
import { leftAt, personRewards } from './person-rewards'

const campaign = { act: 7, actNow: 7, area: 70, rewards: [] } as const
const DAY = 24 * 60 * 60 * 1000
const READ = { level: 72, at: 1000 * DAY }
const at = (level: number | null, marks: LevelingMarks | null, days = 0) =>
  personRewards(
    { campaign, character: level === null ? null : { level } },
    marks,
    READ.at + days * DAY
  )
const MATCHED: LevelingMarks = {
  ...NO_MARKS,
  matched: { fire: READ, cold: READ, lightning: READ, spirit: READ }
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

it('warns of each number by when that one was read', () => {
  const marks = { ...MATCHED, matched: { ...MATCHED.matched, fire: { ...READ, level: 80 } } }
  expect(at(80, marks).left).toMatchObject({ cold: 5, lightning: 5, spirit: 10 })
  expect(at(80, marks).left.fire).toBeUndefined()
})

it('warns again a week later who goes up no more levels, until they say they have them', () => {
  const last = { level: 100, at: READ.at }
  const marks = { ...MATCHED, matched: { fire: last, cold: last, lightning: last, spirit: last } }
  expect(at(100, marks, 6)).not.toHaveProperty('isOnlyRest')
  expect(at(100, marks, 6).left.spirit).toBeUndefined()
  expect(at(100, marks, 7)).toMatchObject({ left: { fire: 5, spirit: 10 }, isOnlyRest: true })
  const all = at(100, withRestTaken(marks), 700)
  expect([all.left.fire, all.left.spirit]).toEqual([undefined, undefined])
  expect(all).not.toHaveProperty('isOnlyRest')
  // Of who never matched, the choices of the campaign may be missing too.
  expect(at(100, null)).not.toHaveProperty('isOnlyRest')
})

it('warns again once the level is known, when it was not as they matched', () => {
  const unknown = { level: null, at: READ.at }
  const marks = { ...MATCHED, matched: { fire: unknown, spirit: unknown } }
  expect(at(null, marks).left.spirit).toBeUndefined()
  expect(at(72, marks).left).toMatchObject({ fire: 5, spirit: 10 })
})

it('takes an early no for the bonuses up to that act, and not for those that came later', () => {
  const nodes = (marks: LevelingMarks) => at(80, marks).has.map(({ node }) => node)
  const early = nodes(withAllTaken(NO_MARKS, 30, false, 2))
  expect(early).not.toContain(rewardOf('a1-frio').node)
  expect(early).not.toContain(rewardOf('a2-raio').node)
  expect(early).toContain(rewardOf('a3-fogo').node)
  expect(early).toContain(rewardOf('a5-spirit').node)
  // One said in an older version does not tell when.
  const { notAll: _, ...old } = withAllTaken(NO_MARKS, 30, false, 2)
  expect(nodes(old)).toEqual([])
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
