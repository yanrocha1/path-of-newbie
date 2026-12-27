import path from 'node:path'
import { beforeAll, expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { mostPointsAt } from '../../../shared/poe2/live/level-points'
import { takenFrom } from './build-start'
import { LIVE_TREE_VERSION, loadPassivePoints, type PassivePoints } from './passive-points'
import type { RebuiltCharacter } from './rebuilt'

let points: PassivePoints
let start: number
/** The points around where the class begins, each one a step from another before it. */
let walk: number[]

beforeAll(async () => {
  points = await loadPassivePoints(path.resolve('resources/pob-engine/pob'))
  start = points.startOf.get('witch')!
  const starts = new Set(points.startOf.values())
  const seen = new Set([start])
  for (const id of seen) {
    for (const near of points.byId.get(id)!.near) {
      if (seen.size < 100 && !starts.has(near) && !points.byId.get(near)?.ascendancy) {
        seen.add(near)
      }
    }
  }
  walk = [...seen].slice(1)
})

const buildOf = (nodes: readonly number[]) =>
  ({
    character: { className: 'Witch' },
    sets: {
      activeTreeIndex: 1,
      trees: [
        {
          index: 1,
          treeVersion: LIVE_TREE_VERSION,
          nodes: [start, ...nodes],
          weaponSet1Nodes: [],
          weaponSet2Nodes: []
        }
      ]
    }
  }) as unknown as Poe2Build
const character = (level: number | null, taken: readonly number[] = []): RebuiltCharacter =>
  ({ className: 'witch', level, taken, gone: [] }) as unknown as RebuiltCharacter

const hangsTogether = (taken: readonly number[]): boolean => {
  const has = new Set(taken)
  const seen = new Set([start])
  for (const id of seen) {
    points.byId.get(id)!.near.forEach((near) => has.has(near) && seen.add(near))
  }
  return seen.size === has.size + 1
}

it('shows no more points of the build than fit the level, and keeps all that were read', () => {
  const build = buildOf(walk.slice(0, 78))
  const read = [walk[77]!, walk[76]!]
  const taken = takenFrom(build, points, character(42, read), null)!
  expect(mostPointsAt(42)).toBe(65)
  expect(taken).toHaveLength(65)
  expect(taken).toEqual(expect.arrayContaining(read))
  expect(hangsTogether(taken)).toBe(true)
})

it('goes by the number the person says, down to the points that were read', () => {
  const build = buildOf(walk.slice(0, 78))
  const read = walk.slice(70, 78)
  expect(takenFrom(build, points, character(42, read), 70)).toHaveLength(70)
  const few = takenFrom(build, points, character(42, read), 3)!
  expect(few.toSorted()).toEqual(read.toSorted())
})

it('cuts nothing that fits, nor when the level is not known', () => {
  const build = buildOf(walk.slice(0, 60))
  expect(takenFrom(build, points, character(42), null)).toHaveLength(60)
  expect(takenFrom(buildOf(walk.slice(0, 78)), points, character(null), null)).toHaveLength(78)
})
