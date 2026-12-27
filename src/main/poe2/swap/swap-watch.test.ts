import { expect, it } from 'vitest'
import { worseNumbers, type SwapWatched } from './swap-watch'

const watched = (now: Record<string, number>): SwapWatched => ({
  now,
  floors: Object.fromEntries(Object.entries(now).map(([name, was]) => [name, was - 0.01])),
  chaosImmune: false
})
const BEFORE = watched({
  '=TotalDPS': 100,
  '=Life': 1000,
  '=ChaosResist': 30,
  '=EffectiveMovementSpeedMod': 1.3,
  '=MovementSpeedWhileUsingSkill': 0.65,
  '=AreaOfEffectMod': 1.2,
  '=DurationMod': 1,
  '=Spirit': 90,
  '=Cooldown': -4,
  '=Minion.Life': 500,
  '=3.Minion.Life': 800,
  '=SomethingNew': 9,
  '+spirit': 20
})
const names = (now: Record<string, number>, onlyOwn = false) =>
  worseNumbers(BEFORE, watched({ ...BEFORE.now, ...now }), 'Contagion', onlyOwn).map(
    ({ what, minion, skill, before, after }) =>
      `${minion ? 'minion ' : ''}${what}${skill ? ` of ${skill}` : ''} ${before}>${after}`
  )

it('lists only what got worse, in the order of the card', () => {
  expect(names({})).toEqual([])
  expect(
    names({
      '=Spirit': 60,
      '=DurationMod': 0.8,
      '=AreaOfEffectMod': 1.5,
      '=EffectiveMovementSpeedMod': 1.2,
      '=Cooldown': -6,
      '=SomethingNew': 1
    })
  ).toEqual([
    'moveSpeed 1.3>1.2',
    'duration of Contagion 1>0.8',
    'spirit 90>60',
    'cooldown of Contagion 4>6'
  ])
})

it('says a slower step once, unless the skill slows it more', () => {
  const slower = { '=EffectiveMovementSpeedMod': 1.04 }
  expect(names({ ...slower, '=MovementSpeedWhileUsingSkill': 0.52 })).toEqual([
    'moveSpeed 1.3>1.04'
  ])
  expect(names({ ...slower, '=MovementSpeedWhileUsingSkill': 0.3 })).toHaveLength(2)
})

it('lists a small loss, and leaves out one that no number would show', () => {
  const before = watched({ '=ManaRegenRecovery': 37.4, '=LifeRegenRecovery': 4.04 })
  const after = watched({ '=ManaRegenRecovery': 36.9, '=LifeRegenRecovery': 3.99 })
  expect(worseNumbers(before, after, '')).toMatchObject([
    { what: 'manaRegen', before: 37.4, after: 36.9 }
  ])
})

it('leaves out what the card already shows', () => {
  expect(names({ '=TotalDPS': 1, '=Life': 1, '=ChaosResist': 1 })).toEqual([])
})

it('tells the free Spirit only when the whole did not fall', () => {
  expect(names({ '+spirit': 5 })).toEqual(['freeSpirit 20>5'])
  expect(names({ '+spirit': 5, '=Spirit': 75 })).toEqual(['spirit 90>75'])
})

it('lets the minion that loses most speak for the others', () => {
  expect(names({ '=Minion.Life': 450, '=3.Minion.Life': 400 })).toEqual(['minion life 800>400'])
})

it('keeps the sign of what may be below zero', () => {
  const before = watched({
    '=Minion.FireResist': 10,
    '=Minion.ChaosResist': -20,
    '=LifeRegenRecovery': -5,
    '=EnergyShieldRechargeDelay': -2,
    '=Minion.MinionRevivalSpeed': -5,
    '=3.Minion.MinionRevivalSpeed': -4
  })
  const after = watched({
    '=Minion.FireResist': -15,
    '=Minion.ChaosResist': -45,
    '=LifeRegenRecovery': -12,
    '=EnergyShieldRechargeDelay': -3,
    '=Minion.MinionRevivalSpeed': -6,
    '=3.Minion.MinionRevivalSpeed': -8
  })
  expect(
    worseNumbers(before, after, '').map(({ what, before: was, after: is }) => [what, was, is])
  ).toEqual(
    expect.arrayContaining([
      ['fire', 10, -15],
      ['chaos', -20, -45],
      ['lifeRegen', -5, -12],
      ['shieldDelay', 2, 3],
      // Of two minions, the one that waits longer than before.
      ['revival', 4, 8]
    ])
  )
})

it('compares only the skill itself when it is not the main one', () => {
  expect(names({ '=TotalDPS': 50, '=Spirit': 1, '=AreaOfEffectMod': 1 }, true)).toEqual([
    'damage of Contagion 100>50',
    'area of Contagion 1.2>1'
  ])
})
