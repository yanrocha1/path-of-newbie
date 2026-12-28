import { afterEach, beforeEach, expect, it } from 'vitest'
import { onlyWayTo, planSteps, stepsLeft, type AtlasGraph } from '../../../../shared/poe2/atlas'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAtlasData } from './atlas-data'
import { toldByGame } from './atlas-from-game'
import { changeAtlas, placePath, treeProgress, undoAtlas } from './atlas-progress'
import { offerRoute, putInUse } from './atlas-routes'
import {
  atlasOnDisk,
  chooseAtlas,
  currentAtlasId,
  forgetAtlasAnswers,
  startEmptyAtlas,
  useAtlasStore
} from './atlas-store'
import { bothAtlases } from './both-atlases.test-support'
import { followGameInAtlas } from './follow-game'
import { line, MONK, person, say, show, WITCH } from './game-lines.test-support'
import { openPointsAgain, pretendPointsFile } from './pretend-points-file.test-support'

const both = bothAtlases()
const main = both.pt.trees[0]!
const steps = () => planSteps(treeProgress('main').plan)
const placed = () => treeProgress('main').placed
/** The first points of the recommended order: each touches the start or one before it. */
let P: readonly number[]

let stop: () => void
beforeEach(() => {
  pretendPointsFile()
  useLive.setState({ state: null })
  useAtlasData.setState({ atlas: both.pt, both, pointsRead: true })
  usePoe2Preferences.setState({ language: 'pt', spoilers: false, character: 'build' })
  show(WITCH)
  P = steps().map(({ point }) => point)
  stop = followGameInAtlas()
})
afterEach(() => stop())

it('marks what the game says at once, keeps the route, and says the same after the app opens again', async () => {
  const route = steps()
  say([line(P[0]!, 1), line(P[1]!, 2)])
  expect(placed()).toEqual(P.slice(0, 2))
  expect(steps()).toEqual(route)
  await atlasOnDisk()
  const before = treeProgress('main')
  openPointsAgain()
  expect(treeProgress('main')).toEqual(before)
})

it('takes out only what the game had said, and never what the person marked', () => {
  changeAtlas('main', { placed: [P[0]!, P[1]!] })
  // Taken and given back before the person marked it, or after: the log cannot tell which.
  say([line(P[1]!, 1), line(P[1]!, 2, 'ana', false), line(P[2]!, 3)])
  expect(placed()).toEqual([P[0], P[1], P[2]])
  say([line(P[2]!, 3), line(P[2]!, 4, 'ana', false), line(P[0]!, 5, 'ana', false)])
  expect(placed()).toEqual([P[0], P[1]])
})

it('does not undo the person with an old line, nor with a log that is gone', async () => {
  const lines = [line(P[0]!, 1), line(P[1]!, 2)]
  say(lines)
  changeAtlas('main', { placed: [P[0]!] })
  say([...lines])
  await atlasOnDisk()
  openPointsAgain()
  say([...lines])
  expect(placed()).toEqual([P[0]])
  say([])
  useLive.setState({ state: null })
  expect(placed()).toEqual([P[0]])
  say([...lines, line(P[1]!, 3, 'ana', false), line(P[1]!, 4)])
  expect(placed()).toEqual([P[0], P[1]])
})

it('undoes what the person did, with what the game said since still there', () => {
  placePath(main, [P[0]!], [])
  say([line(P[1]!, 1)])
  undoAtlas('main')
  expect(placed()).toEqual([P[1]])
})

it('fills the only way to a point a cut log tells of, and never chooses between two', () => {
  const ways = both.pt.trees.flatMap((tree) =>
    Object.values(tree.nodes).map(({ id }) => ({
      tree: tree.id,
      id,
      way: onlyWayTo(tree, [], id, new Set())
    }))
  )
  const far = ways.find(({ way }) => way && way.length > 1)!
  const open = ways.find(({ tree, way }) => tree !== far.tree && way === null)!
  const [first, last] = [far.way!.slice(0, -1), far.way!.at(-1)!]
  const taken = { ...line(far.id, 1), tree: far.tree }
  say([taken])
  expect(treeProgress(far.tree).placed).toEqual([...far.way!, far.id])
  // The app put them because of the game, so the game takes them out.
  const back = [far.id, last].map((id, at) => ({
    ...line(id, at + 2, 'ana', false),
    tree: far.tree
  }))
  say([taken, ...back, { ...line(open.id, 5), tree: open.tree }])
  expect(treeProgress(far.tree).placed).toEqual(first)
  expect(treeProgress(open.tree).placed).toEqual([open.id])
})

it('does not go through a point the game says is not taken', () => {
  const edges = { 1: [2, 3], 2: [1, 4], 3: [1, 4], 4: [2, 3, 5], 5: [4] }
  const square: AtlasGraph = {
    id: 'square',
    points: 5,
    starts: [1],
    nodes: Object.fromEntries(
      Object.entries(edges).map(([id, to]) => [
        id,
        { id: Number(id), edges: to, point: 'small', options: [] }
      ])
    )
  }
  expect(onlyWayTo(square, [], 5, new Set())).toBeNull()
  expect(onlyWayTo(square, [], 5, new Set([3]))).toEqual([2, 4])
  expect(onlyWayTo(square, [3], 5, new Set())).toEqual([4])
  // A loose point on the way was marked already.
  expect(onlyWayTo(square, [4], 5, new Set([2]))).toEqual([3])
  expect(onlyWayTo(square, [], 5, new Set([2, 3]))).toBeNull()
})

it('leaves an option not told out of what is next, until a new route asks for it', () => {
  const choice = steps().find(({ option }) => option !== undefined)!
  const left = () => {
    const state = treeProgress('main')
    return stepsLeft(main, planSteps(state.plan), { ...state, told: toldByGame(state) })
  }
  say(P.slice(0, P.indexOf(choice.point) + 1).map((point, at) => line(point, at)))
  expect(treeProgress('main').options).toEqual({})
  expect(left()).not.toContain(choice.point)
  const plan = { ...treeProgress('main').plan!, parts: [{ steps: [choice] }] }
  putInUse(offerRoute({ name: { text: 'x' }, plans: { main: plan }, changed: ['main'] }, 'ai'))
  expect(left()).toEqual([choice.point])
})

it('keeps apart two characters of the same class who took the same point: they are of two leagues', () => {
  const people = [person('bia'), person('ana')]
  show(WITCH, [WITCH], { Witch: ['ana', 'bia'] })
  say([line(P[0]!, 1, 'ana'), line(P[1]!, 2, 'ana'), line(P[0]!, 9, 'bia')], people)
  expect(placed()).toEqual([P[0]])
  // The same when the first one was marked long before the other came.
  useLive.setState({ state: null })
  pretendPointsFile()
  useAtlasData.setState({ atlas: both.pt, both })
  show(WITCH, [WITCH], { Witch: ['ana', 'bia'] })
  say([line(P[0]!, 1), line(P[1]!, 2)])
  say([line(P[0]!, 9, 'bia'), line(P[2]!, 10, 'bia')], [person('bia')])
  expect(placed()).toEqual([P[0], P[1]])
})

it('joins two of the same league: what one gave back the other may take', () => {
  show(WITCH, [WITCH], { Witch: ['ana', 'bia'] })
  say(
    [
      line(P[0]!, 1, 'ana'),
      line(P[1]!, 2, 'ana'),
      line(P[1]!, 3, 'bia', false),
      line(P[1]!, 4, 'bia')
    ],
    [person('bia'), person('ana')]
  )
  expect(placed()).toEqual([P[0], P[1]])
})

it('gives each build its own, and one Atlas to two builds only when the person said so', () => {
  const people = [person('ana'), person('rui', 'monk')]
  const lines = [line(P[0]!, 1, 'ana'), line(P[1]!, 2, 'rui'), line(P[2]!, 3, null)]
  show(WITCH, [WITCH, MONK])
  say(lines, people)
  expect(placed()).toEqual([P[0]])
  const witch = currentAtlasId()
  show(MONK, [WITCH, MONK])
  expect(placed()).toEqual([P[1]])
  chooseAtlas(witch)
  // With one Atlas for both, a line of nobody known is of it too.
  expect(placed()).toEqual([P[0], P[1], P[2]])
  startEmptyAtlas()
  expect(placed()).toEqual([P[1]])
})

it('waits while only the person can say whose the points are', () => {
  changeAtlas('main', { placed: [P[0]!] })
  const again = { ...WITCH, character: { ...WITCH.character, level: 3 } }
  show({ ...again, source: { ...WITCH.source, importedAt: '2026-12-20' } })
  const before = useAtlasStore.getState().atlases
  say([line(P[1]!, 1)])
  expect(useAtlasStore.getState().atlases).toEqual(before)
})

it('changes nothing before the file was read, nor tells the AI again of who was forgotten', async () => {
  useAtlasData.setState({ pointsRead: false })
  const before = useAtlasStore.getState().atlases
  say([line(P[0]!, 1)])
  expect(useAtlasStore.getState().atlases).toBe(before)
  useAtlasData.setState({ pointsRead: true })
  expect(placed()).toEqual([P[0]])
  await forgetAtlasAnswers()
  say([line(P[0]!, 1), line(P[1]!, 2)])
  expect(placed()).toEqual([P[0], P[1]])
  expect(useAtlasStore.getState().untold).toBe(true)
})
