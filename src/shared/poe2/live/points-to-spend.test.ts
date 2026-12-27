import { expect, it } from 'vitest'
import type { Poe2CompactTree, Poe2TreeNode } from '../tree'
import type { LiveState } from './live-state'
import { liveTold } from './live-told'

const node = (id: number, more: Partial<Poe2TreeNode> = {}): Poe2TreeNode => ({
  id,
  x: 0,
  y: 0,
  kind: 'small',
  name: `Point ${id}`,
  stats: [],
  edges: [id - 1, id + 1],
  ...more
})
const TREE = {
  version: '1_0',
  nodes: Object.fromEntries(Array.from({ length: 200 }, (_, at) => [String(at + 1), node(at + 1)]))
} as unknown as Poe2CompactTree

const pointsOf = (level: number, taken: number, more: Partial<LiveState> = {}): unknown => {
  const state = {
    character: {
      level,
      taken: Array.from({ length: taken }, (_, at) => at + 1),
      source: 'game-log'
    },
    className: 'witch',
    missing: null,
    question: null,
    ...more
  } as unknown as LiveState
  const told = liveTold({
    state,
    tree: TREE,
    build: null,
    whichBuild: 'no-build',
    pieces: [],
    isWhoKnown: true,
    numbers: null
  })
  return JSON.parse(told!.points).mayHaveToSpend
}

it('says that points may be waiting, once the campaign gave all of its own', () => {
  expect(pointsOf(78, 84)).toBe('up to 17: the game does not tell how many')
  expect(pointsOf(78, 101)).toBeUndefined()
  // Before the end of the campaign, or with something of the log missing, nobody knows.
  expect(pointsOf(40, 30)).toBeUndefined()
  expect(pointsOf(78, 84, { missing: 'beginning' })).toBeUndefined()
})
