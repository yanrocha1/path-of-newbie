import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  connectedPoints,
  onlyWayTo,
  pathTo,
  planSteps,
  stepsLeft
} from '../../../../shared/poe2/atlas'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAtlasData } from './atlas-data'
import { toldByGame } from './atlas-from-game'
import { changeAtlas, treeProgress } from './atlas-progress'
import { atlasOnDisk, currentAtlas, currentAtlasId, startEmptyAtlas } from './atlas-store'
import { bothAtlases } from './both-atlases.test-support'
import { followGameInAtlas } from './follow-game'
import { heldByOther, useGameInAtlas } from './game-in-atlas'
import { line, MONK, person, say, show, WITCH } from './game-lines.test-support'
import { openPointsAgain, pretendPointsFile } from './pretend-points-file.test-support'
import { keepPlayersApart, shareAtlas } from './share-atlas'

const both = bothAtlases()
const main = both.pt.trees[0]!
const ANA = person('ana')
const RUI = person('rui', 'monk')
const placed = () => treeProgress('main').placed
const sorted = (points: readonly number[]) => [...points].sort((a, b) => a - b)
const question = () => useGameInAtlas.getState().question
const answer = (give: typeof shareAtlas): void => give(question()!.who, question()!.mine)
const left = (): readonly number[] => {
  const state = currentAtlas().trees.main
  return stepsLeft(main, planSteps(treeProgress('main').plan), {
    placed: placed(),
    options: treeProgress('main').options,
    told: state && toldByGame(state),
    held: heldByOther('main')
  })
}

/** Eighteen points in the order of the route, taken by the two by turns: 8 by Rui, 10 by Ana. */
const OF_RUI = [0, 3, 4, 7, 8, 11, 12, 15]
let P: readonly number[]
let ruis: readonly number[]
let anas: readonly number[]
const eighteen = () =>
  P.slice(0, 18).map((point, at) => line(point, at + 1, OF_RUI.includes(at) ? 'rui' : 'ana'))

let stop: () => void
beforeEach(() => {
  pretendPointsFile()
  useLive.setState({ state: null })
  useAtlasData.setState({ atlas: both.pt, both, pointsRead: true })
  usePoe2Preferences.setState({ language: 'pt', spoilers: false, character: 'build' })
  show(WITCH, [WITCH, MONK])
  P = planSteps(treeProgress('main').plan).flatMap(({ point }) =>
    main.nodes[String(point)]?.point === 'free' ? [] : [point]
  )
  ruis = OF_RUI.map((at) => P[at]!)
  anas = P.slice(0, 18).filter((point) => !ruis.includes(point))
  stop = followGameInAtlas()
})
afterEach(() => stop())

it('offers one Atlas to 10 points that only the 8 of another class tie to the start', async () => {
  expect(connectedPoints(main, anas).length).toBeLessThan(10)
  say(eighteen(), [ANA, RUI])
  expect(question()).toEqual({ is: 'one-atlas', who: ['rui'], mine: ['ana'] })
  // Not marked before the answer, and not asked for by the route either.
  expect(sorted(placed())).toEqual(sorted(anas))
  expect(left().filter((point) => ruis.includes(point))).toEqual([])
  expect(left()[0]).toBe(P[18])

  answer(shareAtlas)
  expect(question()).toBeNull()
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 18)))
  expect(left()[0]).toBe(P[18])
  const shared = currentAtlasId()
  show(MONK, [WITCH, MONK])
  expect(currentAtlasId()).toBe(shared)

  await atlasOnDisk()
  openPointsAgain()
  say(
    [...eighteen(), line(P[18]!, 30, 'rui'), line(P[19]!, 31, 'ana'), line(P[20]!, 32, null)],
    [RUI, ANA]
  )
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 21)))
  expect(question()).toBeNull()
})

it('offers it as well with the build of the other one on the screen', () => {
  show(MONK, [WITCH, MONK])
  say(eighteen(), [ANA, RUI])
  expect(question()).toEqual({ is: 'one-atlas', who: ['ana'], mine: ['rui'] })
  answer(shareAtlas)
  show(WITCH, [WITCH, MONK])
  expect(placed()).toHaveLength(18)
})

it('does not ask again after a no, with either build and after the app opens again', async () => {
  say(eighteen(), [ANA, RUI])
  answer(keepPlayersApart)
  expect(question()).toBeNull()
  await atlasOnDisk()
  openPointsAgain()
  say([...eighteen(), line(P[18]!, 30, 'ana')], [ANA, RUI])
  expect(question()).toBeNull()
  expect(sorted(placed())).toEqual(sorted([...anas, P[18]!]))
  show(MONK, [WITCH, MONK])
  expect(question()).toBeNull()
  // Being another Atlas, the only way to a point of his is his too.
  expect(placed()).toEqual(expect.arrayContaining([...ruis]))
  expect(placed()).not.toContain(P[18])
})

it('does not offer it when both took one point, unless it was given back in between', () => {
  say([...eighteen(), line(P[0]!, 30, 'ana')], [ANA, RUI])
  expect(question()).toBeNull()
  say([...eighteen(), line(P[0]!, 29, 'rui', false), line(P[0]!, 30, 'ana')], [ANA, RUI])
  expect(question()?.is).toBe('one-atlas')
})

it('does not offer it when each one reaches the start alone', () => {
  const ways = P.map((point) => pathTo(main, [], point) ?? [])
  const mine = ways[0]!
  const other = ways.find((way) => way.length > 0 && !way.some((point) => mine.includes(point)))!
  say(
    [
      ...mine.map((point, at) => line(point, at + 1, 'ana')),
      ...other.map((point, at) => line(point, at + 20, 'rui'))
    ],
    [ANA, RUI]
  )
  expect(question()).toBeNull()
})

it('keeps what the person marked by hand in either of the two', () => {
  show(MONK, [WITCH, MONK])
  changeAtlas('main', { placed: [P[20]!] })
  show(WITCH, [WITCH, MONK])
  changeAtlas('main', { placed: [P[19]!] })
  say(eighteen(), [ANA, RUI])
  answer(shareAtlas)
  expect(placed()).toEqual(expect.arrayContaining([P[19], P[20], ...P.slice(0, 18)]))
})

it('says that it stopped at a new league of the same class, and starts an empty one', () => {
  const old = [line(P[0]!, 1), line(P[1]!, 2)]
  const lines = [...old, line(P[0]!, 20, 'bia')]
  say(old)
  const before = currentAtlasId()
  say(lines, [person('bia'), ANA])
  expect(question()).toMatchObject({ is: 'taken-again', who: ['bia'] })
  expect(placed()).toEqual(P.slice(0, 2))
  startEmptyAtlas()
  expect(currentAtlasId()).not.toBe(before)
  expect(placed()).toEqual([P[0]])
  expect(question()).toBeNull()
})

it('goes on with one whose key changed and whose giving back is missing', async () => {
  say([line(P[0]!, 1), line(P[1]!, 2)])
  const again = [line(P[1]!, 20, 'ana-2')]
  say(again, [person('ana-2')])
  expect(question()).toMatchObject({ is: 'taken-again', who: ['ana-2'] })
  answer(shareAtlas)
  await atlasOnDisk()
  openPointsAgain()
  say([...again, line(P[2]!, 21, 'ana-2')], [person('ana-2')])
  expect(question()).toBeNull()
  expect(placed()).toEqual(P.slice(0, 3))
})

it('marks a point of nobody known only when all who may have taken it have this Atlas', () => {
  const unknown = line(P[18]!, 30, null)
  say([...eighteen(), unknown], [ANA, RUI])
  expect(placed()).not.toContain(P[18])
  answer(shareAtlas)
  expect(placed()).toContain(P[18])
})

it('never gives a point an older date when it is the way to another', () => {
  const { tree, id, way } = both.pt.trees
    .flatMap((one) =>
      Object.values(one.nodes).map((node) => ({
        tree: one.id,
        id: node.id,
        way: onlyWayTo(one, [], node.id, new Set()) ?? []
      }))
    )
    .find((one) => one.way.length > 1)!
  const near = way[0]!
  const taken = { ...line(near, 9), tree }
  say([taken])
  changeAtlas(tree, { placed: [] })
  say([{ ...line(id, 5), tree }, taken])
  expect(treeProgress(tree).placed).toEqual([...way, id])
  expect(currentAtlas().trees[tree]?.game?.[near]).toBe(`+${taken.at}|ana`)
})
