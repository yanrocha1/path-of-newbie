import { readFile } from 'node:fs/promises'
import { beforeAll, expect, it } from 'vitest'
import { graphIn } from '../../../shared/poe2/live/points-ahead'
import { put, standing, type Placed } from '../../../shared/poe2/live/weapon-sets'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import type { PlannerPoint } from '../build/planner-points'
import { getCompactTreeJsonPath } from '../engine/pob-engine-paths'
import { levelledPoints } from './point-levels'
import type { LevelledStage } from './stage-levels'

let tree: Poe2CompactTree
beforeAll(async () => {
  tree = JSON.parse(await readFile(getCompactTreeJsonPath('1_0'), 'utf8'))
})

const stage = (from: number, to: number): LevelledStage => ({
  from,
  to,
  selection: { treeIndex: 1, skillSetId: '1', itemSetId: '1', weaponSet: 1 }
})
const point = (node: number, from: number, to: number, more = {}): PlannerPoint => ({
  node,
  from,
  to,
  weaponSet: 0,
  ofAscendancy: false,
  links: [],
  isAttribute: false,
  attribute: null,
  ...more
})

function around(count: number): { start: number; nodes: number[] } {
  const start = Object.values(tree.nodes).find(({ kind }) => kind === 'class-start')!.id
  const found = new Set([start])
  for (const id of found) {
    for (const next of graphIn(tree).near(id)) {
      const node = tree.nodes[String(next)]
      if (node && ['small', 'notable'].includes(node.kind) && !node.ascendancy) {
        found.add(next)
      }
    }
    if (found.size > count) {
      break
    }
  }
  return { start, nodes: [...found].slice(1, count + 1) }
}

it('spreads a build of one stage over the levels, each point after one it hangs from', () => {
  const { start, nodes } = around(110)
  // As a file has them: in no order that helps.
  const all = nodes.toReversed().map((node) => point(node, 1, 100))
  const levelled = levelledPoints(all, [stage(1, 100)], [start], tree)
  expect(levelled.map(({ node }) => node).toSorted()).toEqual(nodes.toSorted())
  const held = new Set([start])
  let before = 0
  for (const { node, from, to } of levelled) {
    expect(
      graphIn(tree)
        .near(node)
        .some((id) => held.has(id))
    ).toBe(true)
    expect(from).toBeGreaterThanOrEqual(before)
    expect(to).toBe(100)
    held.add(node)
    before = from
  }
  // Never behind what a character of that level can have: one a level, and 24 from the campaign.
  const at = (level: number): number => levelled.filter(({ from }) => from <= level).length
  expect(levelled[0]!.from).toBe(1)
  expect(at(30)).toBeGreaterThanOrEqual(40)
  expect(at(30)).toBeLessThan(55)
  expect(at(90)).toBe(110)
})

it('keeps each point inside its stage, and what was there before at its beginning', () => {
  const { start, nodes } = around(40)
  const early = nodes.slice(0, 10).map((node) => point(node, 1, 29))
  const kept = point(nodes[0]!, 30, 100, { attribute: 'str' })
  const late = nodes.slice(10).map((node) => point(node, 30, 100))
  const stages = [stage(1, 29), stage(30, 100)]
  const levelled = levelledPoints([...early, kept, ...late], stages, [start], tree)
  expect(levelled).toHaveLength(41)
  expect(levelled.filter(({ to }) => to === 29).every(({ from }) => from < 30)).toBe(true)
  expect(levelled.filter(({ to }) => to === 100).every(({ from }) => from >= 30)).toBe(true)
  expect(levelled.find(({ to }) => to === 100)).toEqual(kept)
})

/** The shortest way from the start to a point, both out of it, by small and big points only. */
function wayTo(start: number, end: number, not: readonly number[] = []): number[] | null {
  const from = new Map<number, number>()
  const queue = [start]
  for (const id of queue) {
    for (const next of graphIn(tree).near(id)) {
      const node = tree.nodes[String(next)]
      const isOpen = node && ['small', 'notable'].includes(node.kind) && !node.ascendancy
      if (isOpen && next !== start && !from.has(next) && !not.includes(next)) {
        from.set(next, id)
        queue.push(next)
      }
    }
  }
  const way: number[] = []
  for (let at = from.get(end); at !== start; at = from.get(at)) {
    if (at === undefined) {
      return null
    }
    way.unshift(at)
  }
  return way
}

it('leaves no point loose at any level when the new stage comes to it by another way', () => {
  const { start, nodes } = around(60)
  const changes = nodes.flatMap((end) => {
    const old = wayTo(start, end)
    const other = old && old.length > 0 ? wayTo(start, end, old) : null
    return old && other ? [{ end, old, other }] : []
  })
  expect(changes.length).toBeGreaterThan(5)
  for (const { end, old, other } of changes) {
    const joinedTo = (all: ReadonlySet<number>): number[] => {
      const placed = [...all].reduce<Placed>((now, id) => put(now, { id, set: 0 }), new Map())
      const { has } = standing(tree, placed, [start])
      return [...all].filter((id) => has({ id, set: 0 }))
    }
    const later = joinedTo(new Set([...nodes.filter((id) => !old.includes(id)), ...other, end]))
    const all = [
      ...[...old, end].map((id) => point(id, 1, 29)),
      ...later.map((id) => point(id, 30, 100))
    ]
    // The point both have is one stay, as pointsIn makes it.
    const joined = all.flatMap((one) =>
      one.node !== end ? [one] : one.from === 1 ? [{ ...one, to: 100 }] : []
    )
    const levelled = levelledPoints(joined, [stage(1, 29), stage(30, 100)], [start], tree)
    expect(new Set(levelled.map(({ node }) => node))).toEqual(new Set([...old, end, ...later]))
    for (let level = 1; level <= 100; level += 1) {
      const here = new Set(
        levelled.filter(({ from, to }) => from <= level && level <= to).map(({ node }) => node)
      )
      expect(joinedTo(here), `level ${level}, to ${end}`).toHaveLength(here.size)
    }
  }
})

it('gives the points of the ascendancy the levels of its trials', () => {
  const own = Object.values(tree.nodes).filter(
    ({ ascendancy, kind }) => ascendancy === 'Lich' && kind !== 'ascendancy-start'
  )
  const all = own.slice(0, 8).map(({ id }) => point(id, 1, 100, { ofAscendancy: true }))
  const levels = levelledPoints(all, [stage(1, 100)], [], tree).map(({ from }) => from)
  expect(levels).toEqual([22, 22, 38, 38, 65, 65, 65, 65])
})
