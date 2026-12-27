import { expect, it } from 'vitest'
import { gemOrder, gemOrderTold, type AskedGem } from '.'
import { saidOfGem } from './said-by-author'

const gem = (name: string, group: number, more: Partial<AskedGem> = {}): AskedGem => ({
  id: `${name}-${group}`,
  name,
  enabled: true,
  group,
  supports: [],
  ...more
})
const order = (gems: readonly AskedGem[], more: { level?: number } = {}) =>
  gemOrder({ gems, main: gems[0]?.id ?? null, level: more.level ?? null })

it('never raises a skill an item gives, though an uncut gem gives one of the same name', () => {
  const given = order([gem('Spark', 1, { givenBy: 'item' }), gem('Comet', 2)])
  expect(given.skills[0]).toMatchObject({ name: 'Spark', why: 'main-item', raises: false })
  expect(given.raiseFirst?.name).toBe('Comet')
  const { raiseLast } = gemOrderTold(given, '') as { raiseLast: object[] }
  expect(raiseLast[0]).toMatchObject({ skill: 'Spark', comesFrom: 'an item' })
  expect(raiseLast[0]).not.toHaveProperty('needs')
})

it('does not call a trigger or a totem holder the damage', () => {
  expect(order([gem('Cast on Critical', 1), gem('Comet', 2)]).skills[0]?.why).toBe('main-skill')
  expect(order([gem('Spell Totem', 1)]).skills[0]?.why).toBe('main-skill')
})

it('says the next support of a shared group when only the first skill of it waits for a level', () => {
  const supports = ['Rapid Attacks I']
  const next = order([gem('Sunder', 1, { supports }), gem('Boneshatter', 1, { supports })], {
    level: 14
  }).nextSupport
  expect([next?.skill.name, next?.support.name]).toEqual(['Boneshatter', 'Rapid Attacks I'])
})

it.each([
  ['Main skill', 'main'],
  ['main damage until level 40', 'main'],
  ['Main skill is Comet', null],
  ['A skill principal é Comet', null],
  ['For bosses', 'boss'],
  ['Arc for bosses', 'boss'],
  ['Use Comet for bosses', null],
  ['For bosses, swap this out', null]
])('takes from "%s" only what is said of the gem itself', (note, said) => {
  expect(saidOfGem([note], 'Arc')).toBe(said)
})
