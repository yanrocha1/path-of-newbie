import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { mainPointsOf } from './main-points'
import { effectOf } from './point-group'
import type { TreePoint } from './tree-scene'

const tree = JSON.parse(
  readFileSync(path.resolve('resources/poe2-trees/1_0.json'), 'utf8')
) as Poe2CompactTree
const named = Object.values(tree.nodes).filter(
  ({ kind }) => kind === 'notable' || kind === 'keystone'
)
const points = (...names: string[]): TreePoint[] =>
  names.map((name) => {
    const node = named.find((one) => one.name === name)
    if (!node) {
      throw new Error(`no point named ${name}`)
    }
    return { node, x: 0, y: 0, radius: 1, size: 1, marked: true }
  })

describe('what each named point of the tree is for', () => {
  // A new version of the tree or of the rule moves this table: look at what moved, above all to "other".
  it('puts every one of them in a group', () => {
    const table: Record<string, [everyone: number, ascendancies: number]> = {}
    for (const node of named) {
      const row = (table[effectOf(node).group] ??= [0, 0])
      row[0] += 1
      row[1] += node.ascendancy ? 1 : 0
    }
    expect(table).toEqual({
      survive: [321, 52],
      damage: [557, 70],
      minions: [54, 4],
      control: [60, 6],
      resources: [139, 29],
      speed: [93, 6],
      skills: [52, 52],
      other: [90, 40]
    })
  })

  it.each([
    ['Raw Power', 'damage'],
    ['Infused Flesh', 'survive'],
    ['Chaos Inoculation', 'survive'],
    ['Deadly Swarm', 'minions'],
    // The first strong effect: not the price before it, nor what comes after.
    ['Casting Cascade', 'speed'],
    ['Wide Barrier', 'survive'],
    ['Spiral into Mania', 'speed'],
    // What the enemy suffers is not the person's own defence.
    ['Electrocution', 'damage'],
    ['Battle-hardened', 'survive'],
    // "Poison you inflict" has "on you" in it.
    ['Low Tolerance', 'damage'],
    // It takes life: it is no defence.
    ["Beidat's Will", 'resources'],
    ['Sacrificial Blood', 'damage'],
    ['Apostle of Decay', 'damage'],
    // Of others, not of the person.
    ['Give Up Your Essence', 'other'],
    ['Support Straps', 'other'],
    ['Bone Armour', 'survive'],
    ['Heatproofing', 'survive']
  ])('%s: %s', (name, group) => {
    expect(effectOf(points(name)[0]!.node).group).toBe(group)
  })
})

describe('the list of a build', () => {
  it('leads with keystones, keeps the groups in one order, and starts each with what is new', () => {
    const all = points(
      'Bolstering Presence',
      'Meat Recycling',
      'Raw Power',
      'Pure Energy',
      'Infused Flesh',
      'Chaos Inoculation'
    )
    const before = new Set(points('Raw Power', 'Infused Flesh').map(({ node }) => node.id))
    const main = mainPointsOf(all, tree, before)
    expect(
      main.groups.map(({ kind, points: own }) => [kind, own.map(({ point }) => point.node.name)])
    ).toEqual([
      ['keystones', ['Chaos Inoculation']],
      ['damage', ['Raw Power']],
      ['survive', ['Pure Energy', 'Infused Flesh']],
      ['other', ['Bolstering Presence', 'Meat Recycling']]
    ])
    expect(main.newCount).toBe(4)
  })

  it('marks what is new only while it is the smaller part', () => {
    const all = points('Raw Power', 'Pure Energy', 'Infused Flesh')
    const without = (...names: string[]): Set<number> =>
      new Set(points(...names).map(({ node }) => node.id))
    const marks = (before: Set<number>): boolean => mainPointsOf(all, tree, before).marksNew
    expect(marks(without('Raw Power', 'Pure Energy'))).toBe(true)
    expect(marks(without('Raw Power'))).toBe(false)
  })

  it('calls nothing new in the first stage', () => {
    expect(mainPointsOf(points('Raw Power'), tree, null).newCount).toBe(0)
  })
})
