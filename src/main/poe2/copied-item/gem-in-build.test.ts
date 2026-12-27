import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { gemInBuild } from './gem-in-build'

const gem = (name: string, isSupport = false, enabled = true) => ({ name, isSupport, enabled })
const group = (skill: string, supports: readonly object[], more: object = {}) => ({
  enabled: true,
  mainActiveSkill: 1,
  activeGems: [gem(skill)],
  supportGems: supports,
  ...more
})
/** Only what the question reads. */
const BUILD = {
  sets: {
    activeSkillSetId: '2',
    skills: [
      { id: '1', groups: [group('Fireball', [gem('Scattershot', true)])] },
      {
        id: '2',
        groups: [
          group('Spark', [
            gem('Controlled Destruction', true),
            gem('Rapid Casting I', true, false)
          ]),
          group('Comet', [gem('Controlled Destruction', true)]),
          group('Cast on Critical', [], {
            activeGems: [gem('Cast on Critical'), gem('Frost Bomb')]
          }),
          group('Pretend Gift', [], { activeGems: [gem('Arc')], givenBy: 'item' }),
          group('Flame Wall', [], { enabled: false })
        ]
      }
    ]
  }
} as unknown as Poe2Build

it.each([
  ['Spark', 'own', []],
  ['Controlled Destruction', 'in', ['Spark', 'Comet']],
  ['Frost Bomb', 'in', ['Cast on Critical']],
  ['Fireball', 'later', []],
  ['Scattershot', 'later', []],
  ['Rapid Casting I', 'none', []],
  ['Arc', 'none', []],
  ['Flame Wall', 'none', []],
  ['Pretend Gem', 'none', []]
])('says where %s is in the build', (name, is, skills) => {
  expect(gemInBuild(BUILD, name)).toEqual({ is, skills })
})
