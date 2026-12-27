import { expect, it } from 'vitest'
import type { Poe2Build } from './build-types'
import { phaseAtLevel, phasesOf } from './phases'

const phases = (...titles: string[]) =>
  phasesOf({
    source: { kind: 'pob' },
    sets: {
      activeItemSetId: '1',
      activeSkillSetId: '1',
      activeConfigSetId: '1',
      activeTreeIndex: 1,
      trees: titles.map((title, at) => ({ index: at + 1, title })),
      items: [],
      skills: [],
      configs: []
    }
  } as unknown as Poe2Build)
const at = (level: number, ...titles: string[]) => phaseAtLevel(phases(...titles), level)?.title

it('gives each level the last stage begun, whatever the order of the file and the word in the title', () => {
  const newestFirst = ['Endgame lvl 90', 'Endgame lvl 65', 'lvl 20']
  expect([30, 70, 95].map((level) => at(level, ...newestFirst))).toEqual([
    'lvl 20',
    'Endgame lvl 65',
    'Endgame lvl 90'
  ])
  const early = ['lvl 20', 'Early endgame lvl 65', 'lvl 90']
  expect([70, 95].map((level) => at(level, ...early))).toEqual(['Early endgame lvl 65', 'lvl 90'])
})

it('keeps the stage without a level before the last one', () => {
  expect(phases('Endgame', 'Swap', 'lvl 50', 'lvl 20').map(({ title }) => title)).toEqual([
    'lvl 20',
    'lvl 50',
    'Swap',
    'Endgame'
  ])
})

it('begins a stage named by an act where that act begins, beside others with levels', () => {
  const guide = ['Act 1', 'Act 3', 'lvl 65', 'Endgame']
  expect(phases(...guide).map(({ title }) => title)).toEqual(guide)
  expect([5, 40, 70].map((level) => at(level, ...guide))).toEqual(['Act 1', 'Act 3', 'lvl 65'])
  expect(at(40, 'Acts 1-2', 'Acts 3-4', 'Endgame')).toBe('Acts 3-4')
  // The level in the title says more than the act.
  expect(phases('Act 2 lvl 24', 'lvl 40')[0]?.level).toBe(24)
})

/** The gems each stage of the trees gets. */
const gemsOf = (trees: readonly string[], gems: readonly string[]) =>
  phasesOf({
    source: { kind: 'pob' },
    sets: {
      activeItemSetId: '1',
      activeSkillSetId: 'saved',
      activeConfigSetId: '1',
      activeTreeIndex: 1,
      trees: trees.map((title, at) => ({ index: at + 1, title })),
      items: [],
      skills: gems.map((title) => ({ id: title, title, groups: [] })),
      configs: []
    }
  } as unknown as Poe2Build).map(({ selection }) => selection.skillSetId)

it('gives each of two final stages the gems of its own level', () => {
  const gems = ['lvl 20 gems', 'Endgame gems lvl 65', 'Endgame gems lvl 90']
  expect(gemsOf(['lvl 20', 'Endgame lvl 65', 'Endgame lvl 90'], gems)).toEqual(gems)
  expect(gemsOf(['lvl 20', 'Endgame'], ['lvl 20 gems', 'Endgame gems lvl 65'])).toEqual([
    'lvl 20 gems',
    'Endgame gems lvl 65'
  ])
})

it('gives each of two final stages its own gems when only one list says the level, or none does', () => {
  const gems = ['Endgame gems', 'Endgame gems boss']
  expect(gemsOf(['Endgame lvl 65', 'Endgame lvl 90'], gems)).toEqual(gems)
  expect(gemsOf(['Endgame', 'Endgame boss'], ['Final gems', 'Final gems boss'])).toEqual([
    'Final gems',
    'Final gems boss'
  ])
})

it('goes by the place in the list when only one of the two lists names the acts', () => {
  const acts = ['Act 1', 'Act 3', 'Act 5']
  expect(gemsOf(['Beginning', 'Middle', 'Maps'], acts)).toEqual(acts)
  expect(gemsOf(['Acts 1-3', 'Acts 4-6'], ['Act 2', 'Act 5'])).toEqual(['Act 2', 'Act 5'])
})
