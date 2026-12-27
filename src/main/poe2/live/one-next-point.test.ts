import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { treeIn } from '../../../shared/poe2/build/build-view'
import { phasesOf } from '../../../shared/poe2/build/phases'
import { LIVE_OFF } from '../../../shared/poe2/live/live-state'
import { liveTold } from '../../../shared/poe2/live/live-told'
import { pointsAhead } from '../../../shared/poe2/live/points-ahead'
import { takenAsSaid } from '../../../shared/poe2/live/said-points'
import { goalOf, inOrder, pointsHeld, pointsOf } from '../../../shared/poe2/live/way-ahead'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { parsePob2Xml } from '../build/pob-parser'

const file = path.resolve(import.meta.dirname, '../../../../resources/poe2-trees/1_0.json')
const tree = JSON.parse(readFileSync(file, 'utf8')) as Poe2CompactTree
const className = 'gemling-legionnaire'

let seed = 7
/** The same numbers every time. */
function chance(): number {
  seed = (seed * 48271) % 2147483647
  return seed / 2147483647
}

const canTake = (id: number): boolean =>
  !['class-start', 'ascendancy-start', 'mastery'].includes(tree.nodes[String(id)]!.kind)

function walkFrom(begun: readonly number[], count: number, ascendancy?: string): number[] {
  const way = [...begun]
  while (way.length < begun.length + count) {
    const from = tree.nodes[String(way[Math.floor(chance() * way.length)])]!
    const near = from.edges.filter(
      (id) => canTake(id) && tree.nodes[String(id)]!.ascendancy === ascendancy && !way.includes(id)
    )
    if (near.length > 0) {
      way.push(near[Math.floor(chance() * near.length)]!)
    }
  }
  return way
}

function madeUpBuild() {
  const nodes = Object.values(tree.nodes)
  const start = nodes.find(({ kind, name }) => kind === 'class-start' && name === 'DUELIST')!
  const inner = nodes.find(
    ({ kind, ascendancy }) => kind === 'ascendancy-start' && ascendancy === 'Gemling Legionnaire'
  )!
  const first = walkFrom([start.id], 24)
  const second = walkFrom(first, 25)
  const ofTrials = walkFrom([inner.id], 4, inner.ascendancy)
  const specs = [first, [...second, ...ofTrials], [...walkFrom(second, 25), ...ofTrials]]
  return parsePob2Xml(
    `<?xml version="1.0" encoding="UTF-8"?><PathOfBuilding2>
<Build level="80" targetVersion="0_1" className="Mercenary" ascendClassName="Gemling Legionnaire" mainSocketGroup="1"/>
<Tree activeSpec="3">${specs
      .map(
        (points, at) =>
          `<Spec title="Level ${[1, 21, 46][at]}" treeVersion="1_0" classId="9" nodes="${points.join(',')}"/>`
      )
      .join('')}</Tree>
<Skills activeSkillSet="1"><SkillSet id="1"/></Skills>
<Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`,
    { kind: 'file', importedAt: '2026-12-24T00:00:00.000Z', fileName: 'made-up.xml' }
  )
}

it('gives the same next point on the Tree tab and on the panel, whatever the person has', () => {
  const build = madeUpBuild()
  const stages = phasesOf(build).map(({ level, selection }) => ({
    level,
    points: [...pointsOf(treeIn(build, selection.treeIndex)!)]
  }))
  expect(stages.map(({ level }) => level)).toEqual([1, 21, 46])
  const all = Object.values(tree.nodes).flatMap(({ id }) => (canTake(id) ? [id] : []))
  const different: unknown[] = []
  let told = 0
  for (let turn = 0; turn < 300; turn += 1) {
    const wanted = stages[turn % 3]!.points
    const share = chance()
    // In order, with holes, or with points of no stage and joined to nothing.
    const taken =
      turn % 2 === 0
        ? wanted.slice(0, Math.floor(wanted.length * share))
        : wanted.filter(() => chance() < share)
    if (turn % 5 === 0) {
      taken.push(all[Math.floor(chance() * all.length)]!)
    }
    const level = 1 + Math.floor(chance() * 99)
    const onTree = goalOf(build, tree, { taken, level, className })?.next?.point
    const found = pointsAhead({ tree, stages, level, taken })
    const who = { className, level, taken: found.taken } as const
    const onPanel = inOrder(found.next, build, tree, who)[0]?.id
    told += onTree === undefined ? 0 : 1
    if (onTree !== onPanel) {
      different.push({ level, taken, onTree, onPanel })
    }
  }
  expect(different).toEqual([])
  expect(told).toBeGreaterThan(200)
})

it('walks on from the number the person says, past the points the game did not tell', () => {
  const build = madeUpBuild()
  const taken = [...pointsOf(treeIn(build, phasesOf(build)[1]!.selection.treeIndex)!)].slice(1, 21)
  const who = { taken, level: 22, className } as const
  const { spent, inAscendancy } = pointsHeld(tree, who)
  const read = spent.size - inAscendancy
  const nextOf = (said?: number): number | undefined =>
    goalOf(build, tree, { ...who, taken: takenAsSaid(build, tree, { ...who, said }) })?.next?.point
  expect(takenAsSaid(build, tree, who)).toBe(taken)
  expect(takenAsSaid(build, tree, { ...who, said: read - 3 })).toBe(taken)
  const more = takenAsSaid(build, tree, { ...who, said: read + 3 })
  expect(more.slice(0, taken.length)).toEqual(taken)
  expect(more).toHaveLength(taken.length + 3)
  expect(more).toContain(nextOf())
  expect(more).not.toContain(nextOf(read + 3))
  expect(nextOf(read + 3)).toBeDefined()
})

it('tells the conversation the same count: the ascendancy and what is off the path apart', () => {
  const build = madeUpBuild()
  const [, second, third] = phasesOf(build).map(({ level, selection }) => ({
    level,
    points: [...pointsOf(treeIn(build, selection.treeIndex)!)]
  }))
  const passives = (points: readonly number[]): number[] =>
    points.filter((id) => canTake(id) && !tree.nodes[String(id)]!.ascendancy)
  const off = Object.values(tree.nodes).find(
    ({ id, ascendancy }) => canTake(id) && !ascendancy && !third!.points.includes(id)
  )!
  const taken = [...passives(second!.points), off.id]
  const told = liveTold({
    state: {
      ...LIVE_OFF,
      on: true,
      className,
      character: { level: 50, taken, source: 'game-log', at: null }
    },
    tree,
    build,
    whichBuild: 'build',
    pieces: [],
    isWhoKnown: true,
    numbers: null
  })
  const left = pointsAhead({ tree, stages: [third!], level: 50, taken }).next.length
  expect(left).toBe(passives(third!.points).length - passives(second!.points).length)
  expect(JSON.parse(told!.target)).toMatchObject({
    pointsMissing: left,
    ascendancyPointsMissing: 4,
    theirPointsOutsideTheBuild: 1
  })
})
