import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { wayTo, type Goal } from '../../../../shared/poe2/live/way-ahead'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { liveTree } from './live-tree'

const file = path.resolve(import.meta.dirname, '../../../../../resources/poe2-trees/1_0.json')
const tree = JSON.parse(readFileSync(file, 'utf8')) as Poe2CompactTree
const WITCH_START = 54447
const MARAUDER_START = 47175

beforeAll(() => {
  vi.stubGlobal(
    'Path2D',
    class {
      moveTo(): void {}
      lineTo(): void {}
      arc(): void {}
    }
  )
})

/** The shortest way from a start to a point so many steps away. */
function walk(start: number, length: number): number[] {
  let ways: number[][] = [[start]]
  const seen = new Set([start])
  for (let step = 0; step < length; step += 1) {
    ways = ways.flatMap((way) =>
      (tree.nodes[String(way.at(-1))]?.edges ?? [])
        .filter((id) => {
          const node = tree.nodes[String(id)]
          const isNew = node && !node.ascendancy && node.kind !== 'class-start' && !seen.has(id)
          seen.add(id)
          return isNew
        })
        .map((id) => [...way, id])
    )
  }
  return ways[0]!.slice(1)
}

const goalTo = (taken: readonly number[], wanted: ReadonlySet<number>): Goal => ({
  ...wayTo(tree, { taken, className: 'lich' }, wanted),
  phase: null
})

describe('liveTree', () => {
  const way = walk(WITCH_START, 12)

  it('walks from what the person has to what the build wants', () => {
    expect(way).toHaveLength(12)
    const has = way.slice(0, 4)
    const wanted = new Set([WITCH_START, ...way])
    const { scene, points, next, target } = liveTree(tree, has, 'Lich', wanted, goalTo(has, wanted))
    expect(points).toBe(4)
    expect(target).toMatchObject({ missing: 8, outside: 0, isOtherClass: false })
    expect(next?.point.node.id).toBe(way[4])
    expect(scene.byId.get(way[4]!)).toMatchObject({ marked: false, planned: 'next' })
    expect(scene.byId.get(way[6]!)).toMatchObject({ marked: false, planned: 'later' })
    expect(scene.marked.map(({ node }) => node.id).sort()).toEqual([WITCH_START, ...has].sort())
  })

  it('marks what to give back, only among what the person has', () => {
    const has = way.slice(0, 4)
    const leaving = new Set([way[3]!, way[5]!])
    const { scene } = liveTree(tree, has, 'Lich', new Set([WITCH_START, ...way]), null, { leaving })
    expect(scene.points.filter((point) => point.leaving).map(({ node }) => node.id)).toEqual([
      way[3]
    ])
  })

  it('leads to the stage of the person, also while the screen shows another one', () => {
    const has = way.slice(0, 4)
    const shown = new Set([WITCH_START, ...way.slice(0, 2)])
    const goal = goalTo(has, new Set([WITCH_START, ...way.slice(0, 6)]))
    const { scene, next, target } = liveTree(tree, has, 'Lich', shown, goal)
    expect(target).toMatchObject({ missing: 0, outside: 0 })
    expect(next?.point.node.id).toBe(way[4])
    expect(scene.byId.get(way[4]!)).toMatchObject({ marked: false, planned: 'next' })
  })

  it('calls the beginning by the class of the person, not the other one that begins there', () => {
    const { scene } = liveTree(tree, walk(50986, 2), 'Gemling Legionnaire', null)
    expect(scene.byId.get(50986)?.node.name).toBe('Mercenary')
  })

  it('begins only where the class of the person does, whatever they passed by', () => {
    const others = tree.nodes[String(MARAUDER_START)]!.edges
    const has = [...way.slice(0, 2), others[0]!]
    const wanted = new Set([WITCH_START, ...has, ...others, ...way])
    const { target, next, scene } = liveTree(tree, has, 'Lich', wanted, goalTo(has, wanted))
    expect(scene.byId.get(MARAUDER_START)?.marked).toBe(false)
    expect(target).toMatchObject({ isOtherClass: false })
    expect(next?.point.node.id).toBe(way[2])
    const { target: far } = liveTree(tree, has, 'Lich', new Set([MARAUDER_START, ...others]))
    expect(far?.isOtherClass).toBe(true)
  })

  it('leads from the beginning when every point was given back', () => {
    expect(goalTo([], new Set([WITCH_START, ...way])).next?.point).toBe(way[0])
  })

  it('always leads to a point beside one the person has and lacks', () => {
    const wanted = new Set([WITCH_START, ...way, ...walk(WITCH_START, 9)])
    const all = [...wanted].filter((id) => id !== WITCH_START)
    for (let mask = 0; mask < 200; mask += 1) {
      // Any subset, also what a jewel lets somebody take apart from the rest.
      const has = all.filter((_, at) => ((mask * 7919) >> (at % 11)) & 1)
      const id = goalTo(has, wanted).next?.point
      expect(has).not.toContain(id)
      const near = id === undefined ? [] : tree.nodes[String(id)]!.edges
      expect(id === undefined || near.some((one) => [WITCH_START, ...has].includes(one))).toBe(true)
      expect(id === undefined).toBe(has.length === all.length)
    }
  })

  it('says when the stage is done and which points are not in it', () => {
    const wanted = new Set([WITCH_START, ...way.slice(0, 3)])
    expect(liveTree(tree, way.slice(0, 5), 'Lich', wanted).target).toEqual({
      missing: 0,
      missingInAscendancy: 0,
      outside: 2,
      isOtherClass: false
    })
  })

  it('rings the point whose turn it is, even one ahead of the stage on the screen', () => {
    const points = way.map((node, index) => ({
      node,
      from: index + 1,
      to: 100,
      weaponSet: 0 as const,
      ofAscendancy: false,
      links: tree.nodes[String(node)]!.edges
    }))
    const none = { points: 0, gems: 0, items: 0 }
    const plan = {
      points,
      starts: [WITCH_START],
      notes: [],
      unknown: none,
      leftOut: none,
      apart: 0,
      attributesUnsaid: 0,
      classKnown: true,
      ascendancy: 'known' as const
    }
    const has = way.slice(0, 3)
    const stage = new Set([WITCH_START, ...has])
    const goal = {
      ...wayTo(tree, { taken: has, className: 'lich' }, stage, { plan, level: 3 }),
      phase: null
    }
    const { target, next, ahead, scene } = liveTree(tree, has, 'Lich', stage, goal)
    expect(target).toMatchObject({ missing: 0 })
    expect(ahead).toEqual({ left: 0, nextLevel: 4 })
    expect(next?.point.node.id).toBe(way[3])
    expect(scene.byId.get(way[3]!)).toMatchObject({ marked: false, planned: 'next' })
  })

  it('does not lead a character to a build of another class', () => {
    const wanted = new Set([MARAUDER_START, ...walk(MARAUDER_START, 5)])
    const { target, next, scene } = liveTree(tree, way, 'Lich', wanted, goalTo(way, wanted))
    expect(target).toMatchObject({ isOtherClass: true, missing: 0, outside: 0 })
    expect(next).toBeNull()
    expect(scene.planned).toEqual([])
  })

  it('shows the person alone without a build', () => {
    expect(liveTree(tree, way, 'Lich', null)).toMatchObject({ points: 12, target: null })
  })

  it('counts the points of the ascendancy apart', () => {
    const ofLich = Object.values(tree.nodes).find(
      ({ ascendancy, kind }) => ascendancy === 'Lich' && kind === 'notable'
    )
    const { points, ascendancy, scene } = liveTree(tree, [...way, ofLich!.id], 'Lich', null)
    expect({ points, ascendancy }).toEqual({ points: 12, ascendancy: 1 })
    expect(scene.marked.some(({ node }) => node.kind === 'ascendancy-start')).toBe(true)
  })
})
