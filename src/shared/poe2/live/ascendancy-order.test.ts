import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { POE2_TREE_VERSIONS, type Poe2Build, type Poe2TreeSpec } from '../build'
import type { Poe2CompactTree } from '../tree'
import { ascendancyOrder } from './ascendancy-order'
import { asksChoice, isChosenInside, isFreePoint } from './free-ascendancy-points'

const ROOT = path.resolve(__dirname, '../../../..')
const TREE = JSON.parse(
  readFileSync(path.join(ROOT, 'resources/poe2-trees/1_0.json'), 'utf8')
) as Poe2CompactTree

// Acolyte of Chayula: 74 begins it, and two ways leave the second point.
//   74 ─ 1347 ─ 50098 ─┬─ 11771 ─ 52395
//                      └─ 47344 ─ 3781
const TRUNK = [1347, 50098]
const LEFT = [11771, 52395]
const RIGHT = [47344, 3781]

type Stage = { readonly title: string; readonly nodes: readonly number[] }

const spec = ({ title, nodes }: Stage, at: number): Poe2TreeSpec => ({
  index: at + 1,
  title,
  treeVersion: '1_0',
  classId: 1,
  ascendClassId: 1,
  nodes: [74, ...nodes],
  weaponSet1Nodes: [],
  weaponSet2Nodes: [],
  attributeOverrides: { str: [], dex: [], int: [] },
  sockets: {}
})
/** An invented build with only what the order reads. */
const build = (stages: readonly Stage[], source: object = { kind: 'code' }): Poe2Build =>
  ({
    source,
    character: { className: 'Monk', ascendancy: 'Acolyte of Chayula', level: 92 },
    sets: {
      trees: stages.map(spec),
      activeTreeIndex: stages.length,
      items: [],
      skills: [],
      configs: [],
      activeItemSetId: '1',
      activeSkillSetId: '1',
      activeConfigSetId: '1'
    }
  }) as unknown as Poe2Build
const alone = (nodes: readonly number[]): Poe2Build => build([{ title: '', nodes }])

const order = (of: Poe2Build, taken: readonly number[] | null = null) => {
  const found = ascendancyOrder({ build: of, tree: TREE, taken })
  return (
    found && {
      places: found.places.map(({ id, place }) => [id, place]),
      unsaid: found.unsaid.toSorted((a, b) => a - b),
      next: found.next
    }
  )
}
const STAGED = build([
  { title: 'Level 30', nodes: TRUNK },
  { title: 'Level 50', nodes: [...TRUNK, ...RIGHT] },
  { title: 'Level 80', nodes: [...TRUNK, ...LEFT, ...RIGHT] }
])

describe('the order of the ascendancy', () => {
  it('goes by the stages of the build, and by the way between the points inside each one', () => {
    expect(order(STAGED)).toEqual({
      places: [
        [1347, 1],
        [50098, 2],
        [47344, 3],
        [3781, 4],
        [11771, 5],
        [52395, 6]
      ],
      unsaid: [],
      next: null
    })
    const found = ascendancyOrder({ build: STAGED, tree: TREE, taken: null })
    expect(found?.places.map(({ ascension }) => ascension)).toEqual([1, 1, 2, 2, 3, 3])
  })

  it('numbers one way alone from the last drawing, and of two only what comes before both', () => {
    expect(order(alone([...LEFT, ...TRUNK]))?.places).toEqual([
      [1347, 1],
      [50098, 2],
      [11771, 3],
      [52395, 4]
    ])
    expect(order(alone([...LEFT, ...RIGHT, ...TRUNK]), [])).toEqual({
      places: [
        [1347, 1],
        [50098, 2]
      ],
      unsaid: [3781, 11771, 47344, 52395],
      next: 1347
    })
  })

  it('goes on from the points already taken, also when one was taken out of order', () => {
    expect(order(STAGED, [1347])?.next).toBe(50098)
    // The build asks for the other side first.
    expect(order(STAGED, [...TRUNK, 11771])).toEqual({
      places: [
        [47344, 4],
        [3781, 5],
        [52395, 6]
      ],
      unsaid: [],
      next: 47344
    })
    // With two ways and one of them done, only the other is left, and that is sure.
    expect(order(alone([...TRUNK, ...LEFT, ...RIGHT]), [...TRUNK, ...LEFT])).toEqual({
      places: [
        [47344, 5],
        [3781, 6]
      ],
      unsaid: [],
      next: 47344
    })
    expect(order(alone([...TRUNK, ...LEFT, ...RIGHT]), TRUNK)?.next).toBeNull()
    expect(order(STAGED, [...TRUNK, ...LEFT, ...RIGHT])).toEqual({
      places: [],
      unsaid: [],
      next: null
    })
  })

  it('never puts one after the other what are only other ways to play', () => {
    const ways = build([
      { title: 'Bosses', nodes: [...TRUNK, ...LEFT] },
      { title: 'Maps', nodes: [...TRUNK, ...RIGHT] }
    ])
    expect(order(ways)?.places).toEqual([
      [1347, 1],
      [50098, 2],
      [47344, 3],
      [3781, 4]
    ])
  })

  it('takes the order written in a file of the planner', () => {
    const planned = [...TRUNK, 11771, 47344, 52395, 3781].map((node) => ({
      node,
      from: 1,
      to: 100,
      weaponSet: 0,
      ofAscendancy: true,
      links: []
    }))
    const of = build([{ title: '', nodes: [...TRUNK, ...LEFT, ...RIGHT] }], {
      kind: 'planner',
      plan: { points: planned, starts: [74] }
    })
    expect(order(of)?.places.map(([id]) => id)).toEqual([1347, 50098, 11771, 47344, 52395, 3781])
  })

  it('gives what is chosen inside a point its place, and no place to what is free', () => {
    // A Master at Arms chooses 37 inside 34566, and Blood Mage begins at a free point.
    const found = ascendancyOrder({
      build: alone([37, 34566, 27144, 30726, 45394]),
      tree: TREE,
      taken: null
    })
    const at = (id: number) => found?.places.find((one) => one.id === id)
    expect(at(34566)).toEqual({ id: 34566, place: 4, ascension: 2 })
    expect(at(37)).toEqual({ id: 37, place: 4, ascension: 2, inside: 34566 })

    const blood = TREE.nodes['8415']!
    const first = blood.edges.find(
      (id) => TREE.nodes[String(id)]!.kind !== 'ascendancy-start' && !isFreePoint(id, '1_0')
    )!
    expect(order(alone([first]))?.places).toEqual([[first, 1]])
    expect(order(alone([8415, first]))?.places).toEqual([[first, 1]])
  })

  it('says nothing to who is of another ascendancy, or of a build without one', () => {
    expect(order(STAGED, [34566])).toBeNull()
    expect(order(alone([]))).toBeNull()
  })

  it('knows the free points and the ones inside others of every tree the engine has', () => {
    const data = path.join(ROOT, 'resources/pob-engine/pob/src/TreeData')
    const versions = readdirSync(data).filter((name) => /^\d+_\d+$/.test(name))
    expect(versions.toSorted()).toEqual([...POE2_TREE_VERSIONS].toSorted())
    for (const version of POE2_TREE_VERSIONS) {
      const text = readFileSync(path.join(data, version, 'tree.lua'), 'utf8').replaceAll(
        '\r\n',
        '\n'
      )
      const points = [...text.matchAll(/\n\t\t\[(\d+)\]=\{\n([\s\S]*?)\n\t\t\}/g)].filter(
        ([, , of]) => of!.includes('ascendancyName=')
      )
      expect(points.length).toBeGreaterThan(50)
      for (const [, id, of] of points) {
        const said = [isChosenInside, isFreePoint, asksChoice].map((is) => is(Number(id), version))
        expect([version, id, ...said]).toEqual([
          version,
          id,
          of!.includes('isMultipleChoiceOption=true'),
          of!.includes('isFreeAllocate=true'),
          /isMultipleChoice(?:Variant)?=true/.test(of!)
        ])
      }
    }
  })
})
