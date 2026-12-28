// An invented person of level 83 whose second set has two points of the stage before in the way.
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

export const COMMON = line(100, 80)
/** Common in the first stage, and of the first set in the second. */
export const TO_ONE = line(200, 5)
export const NEW_COMMON = line(300, 4)
export const ONE = line(400, 17)
export const NEW_ONE = line(600, 2)
export const TWO = line(700, 15)
export const OLD_TWO = 500
/** Of the second set in the first stage, and common in the second. */
export const TO_COMMON = 510
export const NEW_TWO = line(800, 9)

const hung = (ids: readonly number[], from: number) =>
  ids.map((id, at) => node(id, [ids[at - 1] ?? from]))

export const FULL_TREE = ofNow(
  treeOf([
    node(START, [], 'class-start'),
    ...hung(COMMON, START),
    ...[TO_ONE, NEW_COMMON, ONE, TWO].flatMap((ids) => hung(ids, COMMON.at(-1)!)),
    ...hung(NEW_ONE, ONE.at(-1)!),
    ...[[OLD_TWO], NEW_TWO].flatMap((ids) => hung(ids, TWO.at(-1)!)),
    node(TO_COMMON, [TO_ONE.at(-1)!, NEW_COMMON.at(-1)!])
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
  [65, placedOf([...COMMON, ...TO_ONE], ONE, [...TWO, OLD_TWO, TO_COMMON])],
  [
    80,
    placedOf(
      [...COMMON, ...NEW_COMMON, TO_COMMON],
      [...ONE, ...TO_ONE, ...NEW_ONE],
      [...TWO, ...NEW_TWO]
    )
  ]
)

const OLD = [...COMMON, ...TO_ONE, ...ONE, ...TWO, OLD_TWO, TO_COMMON]
const NEW = [...NEW_COMMON.slice(0, 2), ...NEW_TWO.slice(0, 2)]
const at = (level: number, ids: readonly number[]) =>
  Object.fromEntries(ids.map((id) => [id, level]))

/** The first stage whole: 85 common ones and 17 in each set. */
export const OLD_WHO = { level: 79, taken: OLD, className: null, enteredAt: at(70, OLD) } as const
/** Four points later: 87 common ones, 17 in the first set and 19 in the second, 106 of the levels. */
export const FULL_WHO = {
  level: 83,
  taken: [...OLD, ...NEW],
  className: null,
  enteredAt: { ...at(70, OLD), ...at(82, NEW) }
} as const
