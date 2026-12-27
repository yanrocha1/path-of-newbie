import { expect, it } from 'vitest'
import { POE2_TREE_VERSIONS, type Poe2Build } from '../build'
import type { Poe2CompactTree } from '../tree'
import { pointsAhead } from './points-ahead'
import { setPath } from './set-path'

const VERSION = POE2_TREE_VERSIONS.at(-1)!
const TREE = {
  version: VERSION,
  nodes: Object.fromEntries(
    [1, 2, 3, 4].map((id) => [
      id,
      { id, kind: id === 1 ? 'class-start' : 'small', edges: id === 1 ? [] : [id - 1] }
    ])
  )
} as unknown as Poe2CompactTree

const stagesOf = (...levels: readonly (number | null)[]) =>
  levels.map((level) => ({ level, points: [1, 2, 3] }))
const at = (level: number | null, ...levels: readonly (number | null)[]): number =>
  pointsAhead({ tree: TREE, stages: stagesOf(...levels), level, taken: [2, 3] }).stage

it('goes by the level between stages of a guide that change only gems and pieces', () => {
  expect(at(70, 1, 20, 65, 90)).toBe(2)
  expect(at(90, 1, 20, 65, 90)).toBe(3)
  // Only the points can tell of a stage without a level, or of somebody without one.
  expect(at(70, 1, null)).toBe(1)
  expect(at(null, 1, 20, 65, 90)).toBe(3)
})

it('does the same with points of one set of weapons', () => {
  const build = {
    source: { kind: 'file', importedAt: '' },
    character: { className: 'Witch', ascendancy: 'None', level: 95 },
    sets: {
      trees: [1, 65, 90].map((level, index) => ({
        index: index + 1,
        title: `Level ${level}`,
        treeVersion: VERSION,
        nodes: [1, 2, 3],
        weaponSet1Nodes: [3],
        weaponSet2Nodes: [],
        attributeOverrides: { str: [], dex: [], int: [] }
      })),
      items: [{ id: '1', title: '', weaponSet: 1, slots: {}, jewelSockets: {}, runes: {} }],
      skills: [{ id: '1', title: '', groups: [] }],
      configs: [],
      activeTreeIndex: 3,
      activeItemSetId: '1',
      activeSkillSetId: '1',
      activeConfigSetId: '1'
    }
  } as unknown as Poe2Build
  const stage = (level: number | null) => setPath(build, TREE, { level, taken: [2, 3] })?.stage
  expect([stage(70), stage(90), stage(null)]).toEqual([1, 2, 2])
})

it('goes by the level too when only the ascendancy changes between the stages', () => {
  const tree = {
    version: VERSION,
    nodes: {
      ...TREE.nodes,
      50: { id: 50, kind: 'ascendancy-start', ascendancy: 'Lich', edges: [] },
      51: { id: 51, kind: 'small', ascendancy: 'Lich', edges: [50] },
      52: { id: 52, kind: 'small', ascendancy: 'Lich', edges: [51] }
    }
  } as unknown as Poe2CompactTree
  const stages = [
    { level: 1, points: [1, 2] },
    { level: 65, points: [1, 2, 3, 51] },
    { level: 90, points: [1, 2, 3, 51, 52] }
  ]
  const stage = (level: number): number => pointsAhead({ tree, stages, level, taken: [2, 3] }).stage
  expect([stage(70), stage(90)]).toEqual([1, 2])
})
