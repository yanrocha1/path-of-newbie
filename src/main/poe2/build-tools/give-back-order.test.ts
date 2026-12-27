// What the AI is told to give back, replayed one point at a time on trees drawn by lot.
import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { anyPlaced, anyTree, dice, START } from '../../../shared/poe2/live/random-sets.test-fixture'
import { leavingIn } from '../../../shared/poe2/live/set-order'
import {
  countSets,
  placedIn,
  put,
  standing,
  unitsOf,
  without,
  type Placed,
  type SetId
} from '../../../shared/poe2/live/weapon-sets'
import { pointsBack } from './points-back'
import { pointEdit, pointsNote } from './tree-changes'

const MANY = Array.from({ length: 300 }, (_, seed) => seed + 1)

function buildOf(placed: Placed): Poe2Build {
  const inSet = (set: SetId): number[] =>
    [...placed].filter(([, of]) => of === set || of === 'both').map(([id]) => id)
  const tree = {
    index: 1,
    title: '',
    nodes: [START, ...placed.keys()],
    weaponSet1Nodes: inSet(1),
    weaponSet2Nodes: inSet(2),
    attributeOverrides: { str: [], dex: [], int: [] }
  }
  return {
    character: { className: 'Witch', ascendancy: 'None', level: 42 },
    sets: { trees: [tree], activeTreeIndex: 1 }
  } as unknown as Poe2Build
}
const looseIn = (tree: Poe2CompactTree, placed: Placed): number =>
  standing(tree, placed, [START]).loose.length

it('tells an order that never leaves a point loose, and ends in the new tree', () => {
  let told = 0
  for (const seed of MANY) {
    const roll = dice(seed)
    const tree = anyTree(roll)
    const isPlain = seed % 5 === 0
    const drawn = (): Placed => {
      const placed = anyPlaced(tree, roll, 6 + roll(14))
      return isPlain ? new Map([...placed.keys()].map((id) => [id, 0])) : placed
    }
    const [from, to] = [drawn(), drawn()]
    const lines = pointsBack(buildOf(from), buildOf(to), 'unknown' as never, tree)
    const order = lines.find((line) => line.startsWith('Safe order')) ?? ''
    if (lines.some((line) => line.includes('more follow'))) {
      continue
    }
    let now = from
    for (const [, act, id, set] of order.matchAll(
      /(give back|take) Point \d+ \(point (\d+)(?:, weapon set (\d))?\)/g
    )) {
      const one = { id: Number(id), set: Number(set ?? 0) as SetId }
      now = act === 'take' ? put(now, one) : without(now, one)
      expect(looseIn(tree, now), `tree ${seed}, ${act} ${id}`).toBe(0)
      told += 1
    }
    // What is left only waits to be put.
    const left = unitsOf(now).filter(({ id }) => !to.has(id))
    expect(left, `tree ${seed}`).toEqual([])
  }
  expect(told).toBeGreaterThan(1000)
})

it('starts from where the tree the player followed put each point, and not from the new one', () => {
  let changed = 0
  for (const seed of MANY) {
    const roll = dice(seed)
    const tree = anyTree(roll)
    const from: Placed = new Map(
      [...anyPlaced(tree, roll, 8 + roll(14)).keys()].map((id) => [id, 0])
    )
    const to = anyPlaced(tree, roll, 8 + roll(14))
    const person = { own: { taken: [...from.keys()] } } as never
    const lines = pointsBack(buildOf(from), buildOf(to), person, tree)
    const order = lines.find((line) => line.startsWith('Safe order')) ?? ''
    let now = from
    for (const [, act, id, set] of order.matchAll(
      /(give back|take) Point \d+ \(point (\d+)(?:, weapon set (\d))?\)/g
    )) {
      const one = { id: Number(id), set: Number(set ?? 0) as SetId }
      expect(act === 'take' || now.get(one.id) === one.set, `tree ${seed}, has ${id}`).toBe(true)
      now = act === 'take' ? put(now, one) : without(now, one)
      expect(looseIn(tree, now), `tree ${seed}, ${act} ${id}`).toBe(0)
      changed += Number(act === 'give back' && (to.get(one.id) ?? 0) !== 0)
    }
  }
  expect(changed).toBeGreaterThan(20)
})

it('gives back with a bridge all that hangs from it, the farthest first', () => {
  let bridges = 0
  for (const seed of MANY) {
    const roll = dice(seed)
    const tree = anyTree(roll)
    const placed = anyPlaced(tree, roll, 10 + roll(20))
    const big = [...placed.keys()].find((id) => tree.nodes[String(id)]?.kind === 'notable')
    if (big === undefined) {
      continue
    }
    const { edit } = pointEdit(buildOf(placed), tree, {
      kind: 'point',
      add: '',
      remove: `Point ${big}`,
      attribute: null
    })
    const gone = leavingIn({ tree, starts: new Set([START]) }, placed, big)
    expect(new Set(edit.remove), `tree ${seed}`).toEqual(new Set(gone))
    bridges += Number(gone.length > 1)
    const after = new Map([...placed].filter(([id]) => !gone.includes(id)))
    expect(looseIn(tree, after), `tree ${seed}`).toBe(0)
  }
  expect(bridges).toBeGreaterThan(20)
})

it('counts one in each set as a single point in what it says of the level', () => {
  const placed: Placed = new Map(
    Array.from({ length: 140 }, (_, at) => [at + 2, at < 100 ? 0 : at < 120 ? 1 : 2])
  )
  const tree = {
    version: 'test',
    nodes: Object.fromEntries(
      [...placed.keys()].map((id) => [id, { id, kind: 'small', name: '', stats: [], edges: [] }])
    )
  } as unknown as Poe2CompactTree
  expect(countSets(placedIn(tree, buildOf(placed).sets.trees[0]!)).points).toBe(120)
  const build = buildOf(placed)
  expect(pointsNote({ ...build, character: { ...build.character, level: 100 } }, tree)).toBeNull()
})
