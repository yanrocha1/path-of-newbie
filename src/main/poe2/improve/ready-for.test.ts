import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { levelOfPieces, levelOfSteps } from './ready-for'

const STAGES = ['Level 1-21', 'Level 22-44', 'Level 45-64', 'Level 65-100']
const POINTS = Array.from({ length: 110 }, (_, at) => at + 1)
const TREE = { nodes: {} } as unknown as Poe2CompactTree
/** A guide of the game's planner in four files made one: none says a level, and the app keeps 100. */
const JOINED = {
  source: { kind: 'planner' },
  character: { level: 100 },
  sets: {
    activeItemSetId: '4',
    activeSkillSetId: '4',
    activeTreeIndex: 4,
    trees: STAGES.map((title, at) => ({
      index: at + 1,
      title,
      nodes: POINTS.slice(0, [18, 46, 79, 110][at]),
      weaponSet1Nodes: [],
      weaponSet2Nodes: []
    })),
    skills: STAGES.map((title, at) => ({ id: String(at + 1), title, groups: [] })),
    configs: [],
    items: STAGES.map((title, at) => ({ id: String(at + 1), title, slots: {} }))
  }
} as unknown as Poe2Build
const at = (stage: number) => ({ spec: stage, skillSet: stage, itemSet: stage })

it('goes by the stage they are in, and never by the 100 of a guide that says no level', () => {
  expect([1, 2, 3, 4].map((stage) => levelOfPieces(JOINED, at(stage)))).toEqual([1, 22, 45, 65])
})

it('gives small steps only in the last stage, the one they change', () => {
  // 110 points: 24 of the campaign and one of each level after the first.
  expect(levelOfSteps(JOINED, at(4), TREE)).toBe(87)
  expect([1, 2, 3].map((stage) => levelOfSteps(JOINED, at(stage), TREE))).toEqual([
    null,
    null,
    null
  ])
})
