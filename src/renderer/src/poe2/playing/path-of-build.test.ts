// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import tree from '../../../../../resources/poe2-trees/0_4.json'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { LIVE_OFF, type PointClick, type Poe2LiveCharacter } from '../../../../shared/poe2/live'
import { TREE_NOW } from '../../../../shared/poe2/live/way-ahead'
import { takenAsSaid } from '../../../../shared/poe2/live/said-points'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { useBuild } from '../build/current-build'
import { useLive as useLog } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { markByHand, useLive } from './live-character'
import { FollowedStage } from './FollowedStage'
import { usePath } from './path-of-build'
import { PRETEND_BUILD } from './pretend-build.fixture-data'
import { clickPoint } from './click-point'
import { usePlaying } from './use-playing'

const ONLY_NOW = [900001, 900002, 900003]
const treeNow = {
  ...tree,
  nodes: {
    ...tree.nodes,
    ...Object.fromEntries(
      ONLY_NOW.map((id) => [id, { id, name: 'New', kind: 'small', stats: [], edges: [] }])
    )
  }
}
vi.mock('../tree/use-tree-data', () => ({
  useTreeData: (version: string | null) =>
    version === TREE_NOW ? treeNow : version === null ? null : tree
}))

/** Stages of 14, 32, 52, 78 and 112 points, of levels 12, 28, 45, 65 and the last. */
const ALL = PRETEND_BUILD.sets.trees.at(-1)!.nodes.slice(0, 112)
const isStart = (id: number): boolean =>
  (tree as unknown as Poe2CompactTree).nodes[String(id)]?.kind.endsWith('start') ?? false
const correct = vi.fn(async () => {})
const mark = vi.fn<(click: PointClick) => Promise<void>>(async () => {})
const undoMark = vi.fn(async () => {})
const told = (change: Partial<Poe2LiveCharacter>): Poe2LiveCharacter => ({
  level: 30,
  taken: ALL.slice(0, 30),
  source: 'game-log',
  at: null,
  ...change
})

beforeEach(() => {
  localStorage.clear()
  correct.mockClear()
  mark.mockClear()
  Object.assign(window, {
    api: { poe2Live: { correct, mark, undoMark }, poe2Build: { keepMarked: async () => {} } }
  })
  usePoe2Preferences.setState({ character: 'build', language: 'pt' })
  useBuild.setState({
    build: PRETEND_BUILD,
    selection: savedSelection(PRETEND_BUILD),
    loaded: true
  })
  useLive.setState({ game: null, byHand: {} })
  useLog.setState({ state: null })
})
afterEach(cleanup)

const pathWith = (game: Poe2LiveCharacter | null) => {
  useLive.setState({ game })
  return renderHook(usePath).result.current!
}

it('goes on along the way when the person has more points than were read, and keeps those read', () => {
  const read = pathWith(told({}))
  const path = pathWith(told({ said: read.points!.count + 3 }))
  expect(path.points!.count).toBe(read.points!.count + 3)
  expect(path.points!.taken).toEqual([
    ...read.points!.taken,
    ...read.points!.next.slice(0, 3).map(({ id }) => id)
  ])
  expect(path.points!.next[0]).toEqual(read.points!.next[3])
})

it('never takes a point that was read away, however few the person says', () => {
  const read = pathWith(told({}))
  const path = pathWith(told({ said: 25 }))
  expect(path.points!.count).toBe(25)
  expect(path.points!.taken).toEqual(read.points!.taken)
})

it('goes by the number alone when the points themselves are not known', () => {
  const path = pathWith(told({ taken: null, said: 20 }))
  expect(path.points!.count).toBe(20)
  const { nodes } = tree as unknown as Poe2CompactTree
  const inTree = path.points!.taken.filter((id) => !nodes[String(id)]?.ascendancy)
  expect(inTree).toHaveLength(20)
})

it('without the game, finds the stage by the number the person says, not by the level of the file', () => {
  const { result } = renderHook(() => ({ playing: usePlaying(), path: usePath()! }))
  const say = (value: number): void =>
    act(() => result.current.playing.act({ name: 'playing-count', value }))
  expect(result.current.playing.view!.following).toBe(false)
  say(20)
  expect(result.current.path.points!.count).toBe(20)
  expect(result.current.path.stage?.level).toBe(12)
  say(60)
  expect(result.current.path.points!.count).toBe(60)
  expect(result.current.path.stage?.level).toBe(45)
  act(() => result.current.playing.act({ name: 'playing-undo' }))
  expect(result.current.path.points!.count).toBe(20)
  expect(correct).not.toHaveBeenCalled()
})

it('goes on to the stage of the level in any tab, and leaves alone the one the person looks at', () => {
  const shown = (): string | undefined =>
    PRETEND_BUILD.sets.trees[useBuild.getState().selection!.treeIndex]?.title
  const levelUp = (level: number): void =>
    act(() => useLive.setState({ game: told({ level, taken: null }) }))
  renderHook(FollowedStage)
  levelUp(30)
  const first = shown()
  levelUp(46)
  const second = shown()
  expect(second).not.toBe(first)
  act(() => useBuild.setState({ selection: savedSelection(PRETEND_BUILD) }))
  const looked = shown()
  levelUp(47)
  expect(shown()).toBe(looked)
})

it('with the game, hands the number to whoever reads it, and marks nothing by hand', () => {
  useLive.setState({ game: told({ taken: null, said: 20 }) })
  const { result } = renderHook(usePlaying)
  const press = (asked: Parameters<(typeof result.current)['act']>[0]): void =>
    act(() => result.current.act(asked))
  expect(result.current.view!.tree).toMatchObject({ count: 20, corrected: true })
  press({ name: 'playing-count', value: 24 })
  expect(correct).toHaveBeenLastCalledWith(24)
  press({ name: 'playing-take', id: result.current.view!.tree!.ahead[1]! })
  expect(correct).toHaveBeenLastCalledWith(22)
  press({ name: 'playing-forget' })
  expect(correct).toHaveBeenLastCalledWith(null)
  expect(useLive.getState().byHand).toEqual({})
})

it('never shows more points than fit the level when the first ones come from the build', () => {
  // 78 points at level 42, as the build's stage has them: 41 of levels and 24 of the campaign fit.
  const marked = { level: null, taken: ALL.slice(0, 78), past: [] }
  const owner = pathWith(null).owner
  useLive.setState({ byHand: { [owner]: marked } })
  const path = pathWith(told({ level: 42, taken: null }))
  expect(path.points).toMatchObject({ count: 65, estimated: true })
  const { nodes } = tree as unknown as Poe2CompactTree
  expect(path.points!.taken.filter((id) => !nodes[String(id)]?.ascendancy)).toHaveLength(65)
  // The person's own word is not cut, and is no estimate.
  const said = pathWith(told({ level: 42, taken: null, said: 70 }))
  expect(said.points).toMatchObject({ count: 70, estimated: false })
})

it('calls the points of the build an estimate until the person says how many they have', () => {
  const supposed = told({ source: 'build-file' })
  expect(pathWith(supposed).points).toMatchObject({ estimated: true })
  expect(pathWith({ ...supposed, said: 33 }).points).toMatchObject({ count: 33, estimated: false })
  expect(pathWith(told({})).points).toMatchObject({ estimated: false })
})

it.each([1, 2, 4])(
  'supposes no point of who did not start yet, with a guide of %i phases',
  (count) => {
    const trees = PRETEND_BUILD.sets.trees.slice(-count)
    const levels = [1, 28, 45, 65]
    const build = {
      ...PRETEND_BUILD,
      sets: {
        ...PRETEND_BUILD.sets,
        activeTreeIndex: count,
        trees: trees.map((one, index) => ({
          ...one,
          index: index + 1,
          title: count === 1 ? one.title : `Level ${levels[index]}`
        }))
      }
    }
    useBuild.setState({ build, selection: savedSelection(build) })
    const owner = pathWith(null).owner
    act(() => markByHand(owner, { level: 1 }))
    const { result } = renderHook(usePlaying)
    const tree = result.current.view!.tree!
    expect(tree).toMatchObject({ count: 0, taken: [], estimated: false })
    const { nodes } = treeNow as unknown as Poe2CompactTree
    const beside = Object.values(nodes).filter(
      ({ id, edges }) => edges.includes(tree.ahead[0]!) || nodes[tree.ahead[0]!]!.edges.includes(id)
    )
    expect(beside.some(({ id }) => isStart(id))).toBe(true)
    // The first one they take is the only one they have.
    act(() => result.current.act({ name: 'playing-take', id: tree.ahead[0]! }))
    expect(result.current.view!.tree).toMatchObject({ count: 1, ahead: tree.ahead.slice(1) })
  }
)

it('hands a click to whoever reads the game, whether the first points are supposed or told', () => {
  const characters = [{ id: 'ana', className: null, level: 30, points: 30 }]
  useLog.setState({ state: { ...LIVE_OFF, on: true, characters } })
  useLive.setState({ game: told({ source: 'build-file' }) })
  const { result } = renderHook(usePlaying)
  const { ahead, markable, taken } = result.current.view!.tree!
  expect(markable).toBe(true)
  act(() => result.current.act({ name: 'playing-take', id: ahead[0]! }))
  expect(mark).toHaveBeenLastCalledWith({
    of: 'ana',
    taken: true,
    points: [ahead[0]],
    counted: []
  })
  act(() => result.current.act({ name: 'playing-drop', id: taken.at(-1)! }))
  expect(mark.mock.lastCall?.[0]).toMatchObject({ of: 'ana', taken: false })
  expect(mark.mock.lastCall?.[0].points).toContain(taken.at(-1))
  expect(correct).not.toHaveBeenCalled()
  act(() => useLive.setState({ game: told({}) }))
  expect(result.current.view!.tree!.markable).toBe(false)
  act(() => result.current.act({ name: 'playing-count', value: 40 }))
  expect(correct).toHaveBeenLastCalledWith(40)
})

it('gives the next point the Tree tab and the AI go by, whatever number the person says', () => {
  for (const said of [undefined, 25, 31, 36, 44]) {
    const { points, build, data } = pathWith(told(said === undefined ? {} : { said }))
    const who = { taken: ALL.slice(0, 30), level: 30, className: null, said }
    const taken = takenAsSaid(build, data!, who)
    expect(new Set(points!.taken)).toEqual(new Set(taken.filter((id) => !isStart(id))))
  }
})

it('leaves the number where the log is read too, while the game told of nobody', () => {
  useLog.setState({ state: { ...LIVE_OFF, on: true } })
  const { result } = renderHook(usePlaying)
  const press = (asked: Parameters<(typeof result.current)['act']>[0]): void =>
    act(() => result.current.act(asked))
  press({ name: 'playing-count', value: 24 })
  expect(correct).toHaveBeenLastCalledWith(24)
  press({ name: 'playing-count', value: 30 })
  press({ name: 'playing-undo' })
  expect(correct).toHaveBeenLastCalledWith(24)
  press({ name: 'playing-forget' })
  expect(correct).toHaveBeenLastCalledWith(null)
  // One of another class is not who the number is of.
  correct.mockClear()
  useLog.setState({ state: { ...LIVE_OFF, on: true, character: told({}), className: 'monk' } })
  press({ name: 'playing-count', value: 24 })
  expect(correct).not.toHaveBeenCalled()
})

it('counts the points the game has now and the older tree of the build has not', () => {
  const before = pathWith(told({})).points!
  const taken = [...ALL.slice(0, 30), ...ONLY_NOW]
  const { points } = pathWith(told({ taken }))
  expect(points!.count).toBe(before.count + 3)
  expect(points!.next[0]).toEqual(before.next[0])
  const more = pathWith(told({ taken, said: before.count + 4 })).points!
  expect(more.count).toBe(before.count + 4)
  expect(more.next[0]).toEqual(before.next[1])
})

it('finds the stage by the points while the game did not tell the level, not by the level of the file', () => {
  const known = pathWith(told({})).points!
  const { points } = pathWith(told({ level: null }))
  // Thirty points do not fill the second stage; the file is of the last one.
  expect(points!.stage).toBe(0)
  expect(points!.count).toBe(known.count)
  expect(points!.next[0]!.id).toBe(known.next[0]!.id)
})

it('goes by the tree of the game when the one of the build is older', () => {
  const characters = [{ id: 'ana', className: null, level: 30, points: 30 }]
  useLog.setState({ state: { ...LIVE_OFF, on: true, characters } })
  const taken = [...ALL.slice(0, 30), ...ONLY_NOW]
  const path = pathWith(told({ taken }))
  // On the Tree tab, which draws the points of the game, one the old tree has not is theirs too.
  clickPoint(path, ONLY_NOW[2]!, false)
  expect(mark.mock.lastCall?.[0]).toMatchObject({ taken: false, points: [ONLY_NOW[2]] })
  mark.mockClear()
  // One the game no longer has cannot be taken there.
  const gone = path.points!.next.at(-1)!.id
  const { [String(gone)]: _, ...nodes } = path.inGame!.nodes
  clickPoint({ ...path, inGame: { ...path.inGame!, nodes } }, gone, true)
  expect(mark).not.toHaveBeenCalled()
})

it('walks and walks back by clicks with nobody following the game, and undoes a click whole', () => {
  const { result } = renderHook(usePlaying)
  const press = (asked: Parameters<(typeof result.current)['act']>[0]): void =>
    act(() => result.current.act(asked))
  const tree = () => result.current.view!.tree!
  press({ name: 'playing-count', value: 20 })
  const [first, second, third] = tree().ahead
  press({ name: 'playing-take', id: first! })
  expect(tree()).toMatchObject({ count: 21, ahead: expect.arrayContaining([second]) })
  expect(tree().ahead[0]).toBe(second)
  expect(result.current.view!.clicked).toBeUndefined()

  press({ name: 'playing-drop', id: first! })
  expect(tree().count).toBe(20)
  expect(tree().ahead[0]).toBe(first)

  press({ name: 'playing-take', id: third! })
  const { count } = tree()
  expect(tree().taken).toContain(third)
  const early = tree().taken[1]!
  press({ name: 'playing-drop', id: early })
  expect(tree().ahead[0]).toBe(early)
  expect(result.current.view!.clicked).toMatchObject({ n: count - tree().count, taken: false })
  press({ name: 'playing-undo' })
  expect(tree().count).toBe(count)
  expect(result.current.view!.clicked).toBeUndefined()
  expect(mark).not.toHaveBeenCalled()
})

it('offers first the point the person took back, and supposes others in the place of it', () => {
  const read = pathWith(told({})).points!
  const last = read.taken.at(-1)!
  const taken = read.taken.filter((id) => id !== last)
  const marked = { taken: [], dropped: [last], read: read.count }
  expect(pathWith(told({ taken, marked })).points!.next[0]?.id).toBe(last)
  const said = pathWith(told({ taken, marked, said: read.count + 1 })).points!
  expect(said.taken).not.toContain(last)
  expect(said).toMatchObject({ count: read.count + 1 })
  expect(said.next[0]?.id).toBe(last)
})
