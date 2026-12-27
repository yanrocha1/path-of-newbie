// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import tree from '../../../../../resources/poe2-trees/1_0.json'
import type { LiveState, PointClick } from '../../../../shared/poe2/live'
import { liveTold } from '../../../../shared/poe2/live/live-told'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { readPlaying } from '../../../../shared/poe2/windows/playing'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLeveling } from '../leveling/leveling-store'
import { pretendLeveling } from '../leveling/pretend-leveling.fixture-data'
import { useLive as useLog } from '../live/live-store'
import { useLive } from './live-character'
import { PRETEND_BUILD } from './pretend-build.fixture-data'
import { usePlaying } from './use-playing'

vi.mock('../tree/use-tree-data', () => ({
  useTreeData: (version: string | null) => (version === null ? null : tree)
}))

const START = 54447
/** Beside the Witch's beginning: 44871 is common, and one point of each set hangs from it. */
const [COMMON, ONE, TWO] = [44871, 30346, 56216]
const mark = vi.fn<(click: PointClick) => Promise<void>>(async () => {})

beforeEach(() => {
  localStorage.clear()
  mark.mockClear()
  Object.assign(window, { api: { poe2Live: { mark }, poe2Build: { keepMarked: async () => {} } } })
  usePoe2Preferences.setState({ character: 'build', language: 'pt' })
  const spec = {
    ...PRETEND_BUILD.sets.trees[0]!,
    title: 'Level 1-65',
    treeVersion: '1_0' as const,
    nodes: [START, COMMON, ONE, TWO],
    weaponSet1Nodes: [ONE],
    weaponSet2Nodes: [TWO],
    attributeOverrides: { str: [], dex: [], int: [] }
  }
  const build = {
    ...PRETEND_BUILD,
    sets: { ...PRETEND_BUILD.sets, trees: [spec], activeTreeIndex: spec.index }
  }
  useBuild.setState({ build, selection: savedSelection(build), loaded: true })
  useLive.setState({ game: null, byHand: {} })
  useLog.setState({ state: null })
  useLeveling.setState({ plan: null })
})
afterEach(cleanup)

it('marks once the two that one point pays, and lets go of each', () => {
  const { result } = renderHook(usePlaying)
  const treeNow = () => result.current.view!.tree!
  const say = (what: Parameters<typeof result.current.act>[0]): void =>
    act(() => result.current.act(what))
  say({ name: 'playing-count', value: 1 })
  expect(treeNow()).toMatchObject({ taken: [COMMON], count: 1, total: 2, left: 1 })
  expect(result.current.view!.next!.sets).toMatchObject({ set: 1, also: { set: 2 } })
  const [id] = treeNow().ahead
  say({ name: 'playing-take', id: id! })
  say({ name: 'playing-take', id: id! })
  expect(treeNow()).toMatchObject({ taken: [COMMON, ONE, TWO], count: 2, left: 0, ahead: [] })
  expect(treeNow().sets).toEqual({ one: [ONE], two: [TWO] })
  say({ name: 'playing-drop', id: TWO })
  expect(treeNow()).toMatchObject({ taken: [COMMON, ONE], count: 2, ahead: [TWO] })
  expect(result.current.view!.next!.sets).toEqual({ set: 2, isPaid: true })
  say({ name: 'playing-drop', id: COMMON })
  expect(treeNow()).toMatchObject({ taken: [], count: 0 })
})

it('tells the game log of both in one click', () => {
  useLog.setState({ state: { characters: [{ id: 'invented' }] } as never })
  useLive.setState({
    game: { level: 3, taken: [COMMON], source: 'game-log', at: null } as never
  })
  const { result } = renderHook(usePlaying)
  act(() => result.current.act({ name: 'playing-take', id: ONE }))
  expect(mark).toHaveBeenCalledWith({
    of: 'invented',
    taken: true,
    points: [ONE, TWO],
    counted: []
  })
})

it('shows the point already paid in the other set, and the step only with none', async () => {
  const plan = (await pretendLeveling({ act: 1, done: 0 }).get())!
  // Level 3 gave two points, and no bonus counts.
  const none = { ...plan.earned, has: { ...plan.earned.has, points: 0 } }
  useLeveling.setState({ plan: { ...plan, level: 3, earned: none } })
  const play = (...taken: number[]) => {
    const character = { level: 3, taken, source: 'game-log', at: null }
    act(() => useLive.setState({ game: character as never }))
    const told = liveTold({
      state: { character, className: 'Witch', missing: null, question: null } as never as LiveState,
      tree: tree as unknown as Poe2CompactTree,
      build: useBuild.getState().build,
      whichBuild: 'on-screen' as never,
      pieces: [],
      isWhoKnown: true,
      numbers: null
    })
    // What the small window and the second screen receive.
    const view = readPlaying(result.current.view)!
    return { view, next: JSON.parse(told!.target).nextPoint }
  }
  const { result } = renderHook(usePlaying)
  const paid = play(COMMON, ONE)
  expect(paid.view.tree).toMatchObject({ count: 2, ahead: [TWO] })
  expect(paid.view.road).toBeUndefined()
  expect(paid.view.next!.sets).toEqual({ set: 2, isPaid: true })
  expect(paid.next).toMatchObject({ id: TWO, costsNoPoint: expect.any(String) })
  const whole = play(COMMON, ONE, TWO)
  expect(whole.view.tree).toMatchObject({ count: 2, ahead: [] })
  expect(whole.view.road).toBeDefined()
})
