// An invented person of level 83 whose first set is full of points from the stage before.
import { POE2_TREE_VERSIONS, type Poe2Build } from '../build'
import type { Poe2CompactTree } from '../tree'
import { node, START, treeOf } from './random-sets.test-fixture'
import type { Placed, SetId } from './weapon-sets'

const VERSION = POE2_TREE_VERSIONS.at(-1)!
export const ofNow = (tree: Poe2CompactTree): Poe2CompactTree => ({ ...tree, version: VERSION })

export function guideOf(
  ...stages: readonly (readonly [level: number, placed: Placed])[]
): Poe2Build {
  const trees = stages.map(([level, placed], at) => {
    const inSet = (set: SetId): number[] =>
      [...placed].filter(([, of]) => of === set || of === 'both').map(([id]) => id)
    return {
      index: at + 1,
      title: `Level ${level}`,
      treeVersion: VERSION,
      nodes: [START, ...placed.keys()],
      weaponSet1Nodes: inSet(1),
      weaponSet2Nodes: inSet(2),
      attributeOverrides: { str: [], dex: [], int: [] }
    }
  })
  return {
    source: { kind: 'file', importedAt: '' },
    character: { className: 'Witch', ascendancy: 'None', level: 100 },
    sets: {
      trees,
      items: [{ id: '1', title: 'Default', weaponSet: 1, slots: {}, jewelSockets: {}, runes: {} }],
      skills: [{ id: '1', title: 'Default', groups: [] }],
      configs: [],
      activeTreeIndex: trees.length,
      activeItemSetId: '1',
      activeSkillSetId: '1',
      activeConfigSetId: '1'
    }
  } as unknown as Poe2Build
}

/** So many points in a line, each hanging from the one before. */
const line = (first: number, count: number): readonly number[] =>
  Array.from({ length: count }, (_, at) => first + at)

export const COMMON = line(100, 76)
export const OLD_COMMON = line(200, 6)
export const NEW_COMMON = line(300, 6)
export const ONE = line(400, 20)
export const OLD_ONE = line(500, 4)
export const NEW_ONE = line(600, 4)
export const TWO = line(700, 17)
export const NEW_TWO = line(800, 7)

const hung = (ids: readonly number[], from: number) =>
  ids.map((id, at) => node(id, [ids[at - 1] ?? from]))

export const FULL_TREE = ofNow(
  treeOf([
    node(START, [], 'class-start'),
    ...hung(COMMON, START),
    ...[OLD_COMMON, NEW_COMMON, ONE, TWO].flatMap((ids) => hung(ids, COMMON.at(-1)!)),
    ...[OLD_ONE, NEW_ONE].flatMap((ids) => hung(ids, ONE.at(-1)!)),
    ...hung(NEW_TWO, TWO.at(-1)!)
  ])
)

const placedOf = (
  every: readonly number[],
  one: readonly number[],
  two: readonly number[]
): Placed =>
  new Map<number, SetId>([
    ...every.map((id) => [id, 0] as const),
    ...one.map((id) => [id, 1] as const),
    ...two.map((id) => [id, 2] as const)
  ])

export const FULL_BUILD = guideOf(
  [65, placedOf([...COMMON, ...OLD_COMMON], [...ONE, ...OLD_ONE], TWO)],
  [80, placedOf([...COMMON, ...NEW_COMMON], [...ONE, ...NEW_ONE], [...TWO, ...NEW_TWO])]
)

/** 82 common ones, 24 in the first set and 17 in the second: 106 of the levels. */
export const FULL_TAKEN = [...COMMON, ...OLD_COMMON, ...ONE, ...OLD_ONE, ...TWO]
export const FULL_WHO = { level: 83, taken: FULL_TAKEN, className: null } as const
