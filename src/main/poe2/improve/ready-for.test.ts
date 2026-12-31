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
  expect([1, 2, 3, 4].map((stage) => levelOfPieces(JOINED, at(stage), TREE))).toEqual([
    1, 22, 45, 65
  ])
})

it('gives small steps only in the last stage, the one they change', () => {
  // Its 110 points only fit at the 87, and who is at the 65 is already in it.
  expect(levelOfSteps(JOINED, at(4), TREE)).toBe(65)
  expect([1, 2, 3].map((stage) => levelOfSteps(JOINED, at(stage), TREE))).toEqual([
    null,
    null,
    null
  ])
})

/** One of Path of Building, saved at a level of its own in the stage `active`. */
const saidAt = (level: number, titles: readonly string[], active = titles.length): Poe2Build =>
  ({
    ...JOINED,
    source: { kind: 'xml' },
    character: { level },
    sets: {
      ...JOINED.sets,
      activeItemSetId: String(active),
      activeSkillSetId: String(active),
      activeTreeIndex: active,
      trees: titles.map((title, one) => ({ ...JOINED.sets.trees[one]!, title })),
      skills: titles.map((title, one) => ({ ...JOINED.sets.skills[one]!, title })),
      items: titles.map((title, one) => ({ ...JOINED.sets.items[one]!, title }))
    }
  }) as unknown as Poe2Build

it('goes by the level the file says while the person is still in the stage before its last', () => {
  expect(levelOfSteps(saidAt(97, ['Level 1', 'Level 65', 'Endgame']), at(2), TREE)).toBe(97)
  expect(levelOfSteps(saidAt(90, ['Level 65', 'Level 90']), at(1), TREE)).toBe(90)
  // Saved in an earlier stage than theirs: its small steps are behind them.
  expect(levelOfSteps(saidAt(65, ['Level 65', 'Level 90'], 1), at(2), TREE)).toBeNull()
})

it('goes by the points of a guide in one file, without stages, and never by its 100', () => {
  const { sets } = JOINED
  const alone = {
    ...JOINED,
    sets: {
      ...sets,
      activeItemSetId: '1',
      activeSkillSetId: '1',
      activeTreeIndex: 1,
      trees: [{ ...sets.trees[3], index: 1 }],
      skills: [{ ...sets.skills[3], id: '1' }],
      items: [{ ...sets.items[3], id: '1' }]
    }
  } as Poe2Build
  expect(levelOfPieces(alone, at(1), TREE)).toBe(87)
  expect(levelOfSteps(alone, at(1), TREE)).toBe(87)
})
