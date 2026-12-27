// @vitest-environment happy-dom
import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import treeNow from '../../../../../resources/poe2-trees/1_0.json'
import type { Poe2Build, Poe2PlannerPlan } from '../../../../shared/poe2/build'
import type { LiveState, PointClick } from '../../../../shared/poe2/live'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { baseClassOf } from '../../../../shared/poe2/live/game-class-names'
import type { Poe2LiveCharacter } from '../../../../shared/poe2/live/live-character'
import type { ClassNameId } from '../../../../shared/poe2/class-names'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { useBuild } from '../build/current-build'
import { useLive as useLog } from '../live/live-store'
import { keepPlayingTold } from '../live/tell-playing'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { readPlaying } from '../../../../shared/poe2/windows/playing'
import { trialsOfPath, type Trial } from '../tree/trials'
import { useShownTree } from '../tree/use-shown-tree'
import { takenKnown } from './tree-of-path'
import { useLiveTree } from '../tree/use-live-tree'
import { useLive } from './live-character'
import { clickPoint } from './click-point'
import { usePath } from './path-of-build'
import { usePlaying } from './use-playing'

const tree = treeNow as unknown as Poe2CompactTree
vi.mock('../tree/use-tree-data', () => ({
  useTreeData: (version: string | null) => (version === null ? null : tree)
}))
vi.mock('../tree/use-tree-art', () => ({ useTreeArt: () => null }))

/** The parts of the main process that read the game's log and the planner's file. They are not in the
 *  types of the screens, so only what is used here is said. */
type Point = {
  readonly id: number
  readonly near: ReadonlySet<number>
  readonly ascendancy: string | null
}
type Points = {
  readonly byLogId: ReadonlyMap<string, Point>
  readonly byId: ReadonlyMap<number, Point>
  readonly startOf: ReadonlyMap<ClassNameId, number>
}
type Desk = {
  readonly setOn: (on: boolean) => Promise<void>
  readonly look: () => Promise<void>
  readonly correct: (points: number | null) => Promise<void>
  readonly mark: (click: PointClick) => Promise<void>
  readonly undoMark: (of: string) => Promise<void>
  readonly own: () => { readonly taken: readonly number[] } | null
  readonly buildChanged: (build: Poe2Build | null) => void
}
type Log = {
  readonly opened: () => Log
  readonly level: (name: string, className: string, level: number) => Log
  readonly take: (...ids: string[]) => Log
  readonly text: () => string
}
type Main = {
  loadPassivePoints: (pobRoot: string) => Promise<Points>
  createLiveDesk: (outside: object) => Desk
  pretendLog: (at: string) => Log
  plannerGameDataReader: (pobRoot: string) => () => Promise<object>
  plannerBuild: (text: string, game: object) => { xml: string; plan: Poe2PlannerPlan }
  parsePob2Xml: (xml: string, source: Poe2Build['source']) => Poe2Build
}
const PARTS = [
  'live/live-desk',
  'live/live-pretend.test-support',
  'live/passive-points',
  'build/planner-build',
  'build/planner-game-data',
  'build/pob-parser'
]

const POB = path.resolve('resources/pob-engine/pob')
let main: Main
let points: Points
let game: object
let logIdOf: Map<number, string>
let folder: string
let log: string
let desk: Desk
let stop: () => void

beforeAll(async () => {
  const parts = await Promise.all(
    PARTS.map((part) => import(/* @vite-ignore */ path.resolve('src/main/poe2', `${part}.ts`)))
  )
  main = Object.assign({}, ...parts)
  points = await main.loadPassivePoints(POB)
  game = await main.plannerGameDataReader(POB)()
  logIdOf = new Map([...points.byLogId].map(([logId, { id }]) => [id, logId]))
  vi.stubGlobal(
    'Path2D',
    class {
      moveTo(): void {}
      lineTo(): void {}
      arc(): void {}
    }
  )
})

/** Points of the tree one after the other, from where a class begins; another `side`, another way. */
function walk(from: ClassNameId, count: number, side = 0): number[] {
  const start = points.startOf.get(baseClassOf(from))!
  const starts = new Set(points.startOf.values())
  const way = [start]
  while (way.length <= count) {
    const near = [
      ...points.byId.get(way.at(-1)!)!.near,
      ...way.flatMap((id) => [...points.byId.get(id)!.near])
    ]
    const fit = near.filter((id) => {
      const point = points.byId.get(id)
      const kind = tree.nodes[String(id)]?.kind
      return (
        !way.includes(id) &&
        !starts.has(id) &&
        point !== undefined &&
        !point.ascendancy &&
        kind !== undefined &&
        kind !== 'mastery'
      )
    })
    way.push(fit[way.length === 1 ? side : 0]!)
  }
  return way.slice(1)
}

/** What the game's planner writes: no level of the person and no ordinary piece. */
function planner(
  way: readonly number[],
  ascendancy: string | null,
  levelOf = (at: number): number => at + 2
): Poe2Build {
  const text = JSON.stringify({
    name: 'Invented',
    ...(ascendancy && { ascendancy }),
    passives: way.map((id, at) => ({ id: logIdOf.get(id)!, level_interval: [levelOf(at), 100] }))
  })
  const { xml, plan } = main.plannerBuild(text, game)
  return main.parsePob2Xml(xml, {
    kind: 'planner',
    importedAt: '2026-12-24T00:00:00.000Z',
    fileName: 'invented.build',
    plan
  })
}

beforeEach(async () => {
  localStorage.clear()
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-one-source-'))
  log = path.join(folder, 'Client.txt')
  usePoe2Preferences.setState({ character: 'build', language: 'pt' })
  useLive.setState({ game: null, byHand: {} })
  useLog.setState({ state: null })
  stop = keepPlayingTold()
  desk = main.createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    loadPoints: async () => points,
    changed: (state: LiveState) => useLog.setState({ state })
  })
})
afterEach(async () => {
  stop()
  cleanup()
  await desk.setOn(false)
  await rm(folder, { recursive: true, force: true })
})

const NAMES = { mercenary: 'Mercenary', witch: 'Witch', monk: 'Monk', warrior: 'Warrior' } as const
type Played = keyof typeof NAMES

/** What each tab shows of the same moment. */
function bothTabs() {
  const onTree = renderHook(useLiveTree).result.current
  const { view } = renderHook(usePlaying).result.current
  const { state } = useLog.getState()
  cleanup()
  const path = view?.tree
  if (!onTree || !path) {
    throw new Error('a tab shows no tree')
  }
  return {
    said: state?.character?.said,
    target: onTree.target,
    tree: { points: onTree.points, next: onTree.next?.point.node.id },
    playing: { points: path.count, next: path.ahead[0] },
    path,
    held: path.taken
  }
}

/** An old character of another class first, and then a new one. */
async function open(old: Played, build: Poe2Build): Promise<void> {
  const lines = main.pretendLog('2026/12/01 10:00:00').opened()
  walk(old, 40).forEach((id, at) => lines.level('Velho', NAMES[old], at + 2).take(logIdOf.get(id)!))
  await writeFile(log, lines.opened().text())
  useBuild.setState({ build, selection: savedSelection(build), loaded: true })
  await desk.setOn(true)
  await desk.look()
}

async function takes(who: Played, id: number, nth: number, year = 2026): Promise<void> {
  const time = `${year}/12/02 10:${String(nth).padStart(2, '0')}:00`
  const lines = main.pretendLog(time).level('Nova', NAMES[who], nth + 1)
  await appendFile(log, lines.take(logIdOf.get(id)!).text())
  await desk.look()
}

const isBeside = (id: number | undefined, held: readonly number[], who: Played): boolean =>
  id !== undefined &&
  [...held, points.startOf.get(who)!].some((from) => points.byId.get(id)!.near.has(from))

it.each([
  ['mercenary', 'witch', 'Mercenary2'],
  ['mercenary', 'witch', null],
  ['witch', 'monk', 'Witch3'],
  ['monk', 'mercenary', 'Monk2']
] as const)(
  'follows a new %s from the first point to the tenth, with an old %s',
  async (who, old, ascendancy) => {
    const way = walk(who, 30)
    await open(old, planner(way, ascendancy))
    for (let nth = 1; nth <= 10; nth += 1) {
      await takes(who, way[nth - 1]!, nth)
      const { tree: onTree, playing, held } = bothTabs()
      expect(held).toEqual(way.slice(0, nth))
      expect(onTree).toEqual({ points: nth, next: way[nth] })
      expect(playing).toEqual(onTree)
    }
  }
)

it('shows the very points of the Tree tab in a build of the class that begins beside theirs', async () => {
  const way = walk('mercenary', 30)
  const build = planner(way, null)
  await open('witch', { ...build, character: { ...build.character, className: 'Duelist' } })
  await takes('mercenary', way[0]!, 1)
  const { tree: onTree, playing, path } = bothTabs()
  expect(playing).toEqual(onTree)
  expect(playing).toEqual({ points: 1, next: way[1] })
  expect(path.estimated).toBe(false)
})

it('shows the same points, and no next one, in a build of a class that begins elsewhere', async () => {
  const mine = walk('mercenary', 3)
  await open('monk', planner(walk('witch', 30), 'Witch3'))
  await takes('mercenary', mine[0]!, 1)
  const { tree: onTree, playing, path } = bothTabs()
  expect(playing).toEqual({ points: 1, next: undefined })
  expect(playing).toEqual(onTree)
  expect(path).toMatchObject({ elsewhere: true, markable: false, taken: [mine[0]] })
})

it('says one number for what is missing, with the ascendancy and what is off the path apart', async () => {
  const way = walk('mercenary', 30)
  const trials = [...points.byId.values()]
    .filter(({ id }) => tree.nodes[String(id)]?.ascendancy === 'Gemling Legionnaire')
    .filter(({ id }) => ['small', 'notable'].includes(tree.nodes[String(id)]!.kind))
    .filter(({ id }) => logIdOf.has(id))
    .slice(0, 8)
    .map(({ id }) => id)
  expect(trials).toHaveLength(8)
  const off = [...points.byId.get(way[0]!)!.near].find(
    (id) => !way.includes(id) && points.startOf.get('mercenary') !== id && logIdOf.has(id)
  )!
  await open(
    'witch',
    planner([...way, ...trials], 'Mercenary3', () => 1)
  )
  await takes('mercenary', way[0]!, 1)
  await takes('mercenary', off, 2)
  const same = (left: number): void => {
    const { target, path } = bothTabs()
    expect(path).toMatchObject({ left, offPath: 1 })
    expect(target).toMatchObject({ missing: left, missingInAscendancy: 8, outside: 1 })
  }
  same(29)
  // Also when they say they have more than the game told.
  await desk.correct(5)
  same(26)
})

it('takes no point of the ascendancy as won, nor counts from it, while nobody told their points', async () => {
  const way = walk('mercenary', 30)
  // Attributes and Adaptive Capability, of the Gemling Legionnaire.
  const [first, second, other] = [1442, 53108, 3084]
  const build = planner([...way, first, second, other], 'Mercenary3', () => 1)
  useBuild.setState({ build, selection: savedSelection(build), loaded: true })
  const shown = (game: Partial<Poe2LiveCharacter>) => {
    useLive.setState({ game: { level: 40, taken: null, source: 'game-log', at: null, ...game } })
    const { view } = renderHook(usePlaying).result.current
    const { path, scene } = renderHook(() => {
      const path = usePath()
      return { path, ...useShownTree(null, path && takenKnown(path)) }
    }).result.current
    cleanup()
    expect(path?.points).toBeTruthy()
    const said = (all: Iterable<readonly [number, Trial]>) =>
      [...all]
        .map(([id, one]) => [id, one.state === 'taken' ? 'taken' : `${one.state} ${one.place}`])
        .toSorted(([a], [b]) => Number(a) - Number(b))
    const playing = said(trialsOfPath(view!.tree!))
    // The second window, and the tree of the build.
    expect(said(trialsOfPath(readPlaying(JSON.parse(JSON.stringify(view)))!.tree!))).toEqual(
      playing
    )
    expect(said(scene!.trials.map(({ node, trial }) => [node.id, trial!] as const))).toEqual(
      playing
    )
    return playing
  }
  const all = [
    [first, 'ahead 1'],
    [other, 'ahead 3'],
    [second, 'ahead 2']
  ]
  expect(shown({})).toEqual(all)
  // They say only how many points they have.
  expect(shown({ said: 20 })).toEqual(all)
  expect(shown({ taken: [way[0]!, first] })).toEqual([
    [first, 'taken'],
    [other, 'ahead 3'],
    [second, 'next 2']
  ])
  // Out of order: the last one of the build first.
  expect(shown({ taken: [way[0]!, other] })).toEqual([
    [first, 'next 2'],
    [other, 'taken'],
    [second, 'ahead 3']
  ])
})

it('goes on from a point off the path', async () => {
  const way = walk('mercenary', 12)
  const off = [...points.byId.get(way[0]!)!.near].find(
    (id) => !way.includes(id) && points.startOf.get('mercenary') !== id && logIdOf.has(id)
  )!
  await open('witch', planner(way, 'Mercenary2'))
  await takes('mercenary', way[0]!, 1)
  await takes('mercenary', off, 2)
  const { tree: onTree, playing, path, held } = bothTabs()
  expect(path.offPath).toBe(1)
  expect(playing).toEqual(onTree)
  expect(way).toContain(playing.next)
  expect(isBeside(playing.next, held, 'mercenary')).toBe(true)
})

it('goes back by itself to what it read when the corrected number is the same', async () => {
  const way = walk('mercenary', 30)
  await open('witch', planner(way, 'Mercenary2'))
  await takes('mercenary', way[0]!, 1)
  await desk.correct(1)
  expect(bothTabs().said).toBeUndefined()
  await desk.correct(3)
  expect(bothTabs().said).toBe(3)
  // Later than what they said, whatever day this runs.
  await takes('mercenary', way[1]!, 2, 2099)
  expect(bothTabs()).toMatchObject({ said: 4, playing: { points: 4 } })
  await desk.correct(2)
  expect(bothTabs()).toMatchObject({ said: undefined, playing: { points: 2 } })
})

it('goes along when the person switches to another build, and back', async () => {
  const [one, other] = [walk('mercenary', 12), walk('mercenary', 12, 1)]
  const first = planner(one, 'Mercenary2')
  const second = planner(other, 'Mercenary2')
  await open('witch', first)
  await takes('mercenary', one[0]!, 1)
  const use = (build: Poe2Build): void => {
    useBuild.setState({ build, selection: savedSelection(build) })
    desk.buildChanged(build)
  }
  expect(bothTabs().playing).toEqual({ points: 1, next: one[1] })
  use(second)
  const { tree: onTree, playing, path } = bothTabs()
  expect(playing).toEqual(onTree)
  // What they have is still theirs, and the way is the one of the build of now.
  expect(playing.points).toBe(1)
  expect(path.offPath).toBe(1)
  expect(other).toContain(playing.next)
  use(first)
  expect(bothTabs().playing).toEqual({ points: 1, next: one[1] })
})

/** A click as each tab makes it, done once main has answered. */
async function clicks(id: number, taken: boolean, tab: 'tree' | 'playing'): Promise<void> {
  const done: Promise<void>[] = []
  const answer = (work: Promise<void>): Promise<LiveState> => {
    done.push(work)
    return work.then(() => useLog.getState().state!)
  }
  Object.assign(window, {
    api: {
      poe2Live: {
        mark: (click: PointClick) => answer(desk.mark(click)),
        undoMark: (of: string) => answer(desk.undoMark(of))
      }
    }
  })
  if (tab === 'tree') {
    clickPoint(renderHook(usePath).result.current!, id, taken)
  } else {
    const { act } = renderHook(usePlaying).result.current
    act({ name: taken ? 'playing-take' : 'playing-drop', id })
  }
  await Promise.all(done)
  cleanup()
}

it.each(['tree', 'playing'] as const)(
  'marks and unmarks from the %s tab, and all tabs and the engine agree',
  async (tab) => {
    const way = walk('mercenary', 30)
    await open('witch', planner(way, 'Mercenary2'))
    await takes('mercenary', way[0]!, 1)
    const same = (nth: number): void => {
      const { tree: onTree, playing, held } = bothTabs()
      expect(onTree).toEqual({ points: nth, next: way[nth] })
      expect(playing).toEqual(onTree)
      expect(new Set(held)).toEqual(new Set(way.slice(0, nth)))
      expect(new Set(desk.own()?.taken)).toEqual(new Set(held))
    }
    // A point further on takes those that lead to it.
    await clicks(way[3]!, true, tab)
    same(4)
    // The game confirms the first of them: it is counted once.
    await takes('mercenary', way[1]!, 2, 2099)
    same(4)
    await clicks(way[3]!, false, tab)
    same(3)
    await clicks(way[3]!, true, tab)
    same(4)
    // From the middle, what hung from it goes too.
    await clicks(way[2]!, false, tab)
    same(2)
  }
)
