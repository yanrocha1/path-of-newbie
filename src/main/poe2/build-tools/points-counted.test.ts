import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import type { Poe2CompactTree, Poe2TreeNode } from '../../../shared/poe2/tree'
import { REWARD_NODES } from '../../../shared/poe2/leveling'
import { CompactTreeReader } from '../engine/compact-tree-reader'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { parsePob2Xml } from '../build/pob-parser'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { pointsBack } from './points-back'
import { contentsOf } from './told-numbers'
import { pointsNote } from './tree-changes'
import type { PersonNow } from './choose-build'

const node = (id: number, more: Partial<Poe2TreeNode> = {}): Poe2TreeNode => ({
  id,
  x: 0,
  y: 0,
  name: `Point ${id}`,
  kind: 'small',
  stats: [],
  edges: [id - 1, id + 1],
  ...more
})
const REWARDS = [201, 202, 203]
/** Points 2 to 30 in a row from the start of the class, and three rewards that nothing leads to. */
const TREE = {
  version: '1_0',
  nodes: Object.fromEntries(
    [
      node(1, { kind: 'class-start' }),
      ...Array.from({ length: 29 }, (_, at) => node(at + 2)),
      ...REWARDS.map((id) => node(id, { edges: [] }))
    ].map((one) => [one.id, one])
  )
} as unknown as Poe2CompactTree

const buildWith = (nodes: readonly number[], level: number) => {
  const build = parsePob2Xml(PRETEND_XML, {
    kind: 'code',
    importedAt: '2026-12-25T00:00:00.000Z'
  } as never)
  return {
    ...build,
    character: { ...build.character, level },
    sets: {
      ...build.sets,
      trees: build.sets.trees.map((spec) => ({
        ...spec,
        nodes,
        weaponSet1Nodes: [],
        weaponSet2Nodes: []
      }))
    }
  } as typeof build
}
const upTo = (last: number): number[] => Array.from({ length: last }, (_, at) => at + 1)

// The person's own tree carries the rewards of the campaign, or their resistances would come out wrong.
it('does not count the rewards of the campaign as points somebody spent', () => {
  // Level 2 has at most 25 points: 24 taken and three rewards are within it.
  const before = buildWith([...upTo(25), ...REWARDS], 2)
  expect(contentsOf({ build: before, of: 'build' }, TREE)).toContain('Passive points: 24\n')
  expect(pointsNote(before, TREE)).toBeNull()
  expect(pointsNote(buildWith([...upTo(27), ...REWARDS], 2), TREE)).toContain('It uses 26 passive')

  const person = { own: { taken: upTo(25).slice(1) } } as unknown as PersonNow
  const after = buildWith([...upTo(26), ...REWARDS], 2)
  expect(pointsBack(before, after, person, TREE)).toContain(
    'Against the points the player has today, this tree gives back 0 passive points and takes 1 others.'
  )
})

it('counts no reward either in the tree of the app, which has none of them', async () => {
  const tree = (await new CompactTreeReader(getPobEngineResourcePaths().treesDir).read('1_0'))!
  const rewards = [...REWARD_NODES]
  const spent = Object.values(tree.nodes)
    .filter(({ kind, ascendancy }) => kind === 'small' && !ascendancy)
    .slice(0, 11)
    .map(({ id }) => id)
  const person = { own: { taken: [...spent.slice(0, 10), ...rewards] } } as unknown as PersonNow
  const [before, after] = [spent.slice(0, 10), spent].map((nodes) => buildWith(nodes, 20))
  expect(pointsBack(before!, after!, person, tree)).toContain(
    'Against the points the player has today, this tree gives back 0 passive points and takes 1 others.'
  )
})

it('tells the order of the ascendancy of a guide, and never of the points a person already has', () => {
  const file = path.resolve('resources/poe2-trees/1_0.json')
  const tree = JSON.parse(readFileSync(file, 'utf8')) as Poe2CompactTree
  // Attributes and Adaptive Capability, of the Gemling Legionnaire.
  const xml = PRETEND_XML.replace('nodes="1,2,3,4,5"', 'nodes="1442,53108"').replace(
    /treeVersion="\w+"/g,
    'treeVersion="1_0"'
  )
  const build = parsePob2Xml(xml, { kind: 'code', importedAt: '2026-01-01T00:00:00Z' })
  expect(contentsOf({ build, of: 'build' }, tree)).toContain(
    '"point":"Adaptive Capability","place":2'
  )
  expect(contentsOf({ build, of: 'person' }, tree)).not.toContain('ascendancyOrder')
})
