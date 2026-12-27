import { expect, it } from 'vitest'
import type { Poe2Build } from '../build'
import { POE2_TREE_VERSIONS } from '../build'
import type { Poe2CompactTree } from '../tree'
import { anyPlaced, anyTree, dice, node, START, treeOf } from './random-sets.test-fixture'
import { letGoWith, setPath, takenWith } from './set-path'
import { goalOf } from './way-ahead'
import { placedAs, standing, without, type Placed, type SetId } from './weapon-sets'

const VERSION = POE2_TREE_VERSIONS.at(-1)!
const ofNow = (tree: Poe2CompactTree): Poe2CompactTree => ({ ...tree, version: VERSION })

function guideOf(...stages: readonly (readonly [level: number, placed: Placed])[]): Poe2Build {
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

it('never offers a common point while what leads to it is still of one set', () => {
  // The second stage makes 3 common and hangs 4 from it; 5 can be taken already.
  const tree = ofNow(
    treeOf([
      node(START, [], 'class-start'),
      node(2, [START]),
      node(3, [2]),
      node(4, [3]),
      node(5, [2])
    ])
  )
  const first: Placed = new Map([
    [2, 0],
    [3, 1]
  ])
  const alone = guideOf([1, first], [21, new Map([...first, [3, 0], [4, 0]])])
  const taken = [2, 3]
  expect(setPath(alone, tree, { level: 4, taken, stage: 0 })!.steps).toEqual([])
  const other = guideOf([1, first], [21, new Map([...first, [3, 0], [4, 0], [5, 2]])])
  const path = setPath(other, tree, { level: 4, taken, stage: 0 })!
  expect(path.steps.flatMap((step) => step.put)).toEqual([{ id: 5, set: 2 }])
  // The conversation hears of the same one.
  expect(goalOf(other, tree, { level: 4, taken, className: null })?.next).toMatchObject({
    point: 5,
    set: 2
  })
})

it('marks and lets go with a click only what the sets can hold', () => {
  let ways = 0
  for (let seed = 1; seed <= 100; seed += 1) {
    const roll = dice(seed)
    const tree = ofNow(anyTree(roll))
    const all = anyPlaced(tree, roll, 25 + roll(15))
    const build = guideOf([1, all])
    let held: readonly number[] = []
    for (let click = 0; click < 12; click += 1) {
      const path = setPath(build, tree, { level: 50, taken: held })!
      const isTaken = held.length === 0 || roll(4) > 0
      const from = isTaken ? [...all.keys()].filter((id) => !held.includes(id)) : held
      const id = from[roll(from.length)]
      if (id === undefined) {
        break
      }
      const changed = isTaken
        ? takenWith(path, id, { held, named: held })
        : letGoWith(path, id, held)
      expect(changed).toContain(id)
      ways += Number(changed.length > 1)
      held = isTaken ? [...held, ...changed] : held.filter((one) => !changed.includes(one))
      expect(new Set(held).size, `tree ${seed}, twice`).toBe(held.length)
      const now = placedAs(tree, held, [all])
      expect(standing(tree, now, [START]).loose, `tree ${seed}, ${isTaken} ${id}`).toEqual([])
    }
  }
  expect(ways).toBeGreaterThan(100)
})

it('lets go of what a point was holding even when only one set still reaches it', () => {
  // 5 is common: it hangs from 4, and never from 3, which is of the first set.
  const tree = ofNow(
    treeOf([
      node(START, [], 'class-start'),
      node(2, [START]),
      node(3, [2]),
      node(4, [2]),
      node(5, [3, 4])
    ])
  )
  const all: Placed = new Map([
    [2, 0],
    [3, 1],
    [4, 0],
    [5, 0]
  ])
  const path = setPath(guideOf([1, all]), tree, { level: 9, taken: [2, 3, 4, 5] })!
  expect(letGoWith(path, 4, [2, 3, 4, 5])).toEqual([4, 5])
  expect(takenWith(path, 5, { held: [2, 3], named: [2, 3] })).toEqual([4, 5])
  expect(standing(tree, without(all, { id: 4, set: 0 }), [START]).loose).toEqual([
    { id: 5, set: 0 }
  ])
})
