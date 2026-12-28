// @vitest-environment happy-dom
import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import tree from '../../../../../resources/poe2-trees/0_4.json'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { LIVE_OFF, type LiveState, type Poe2LiveCharacter } from '../../../../shared/poe2/live'
import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import { missingOf } from '../../../../shared/poe2/live/said-points'
import { goalOf, TREE_NOW } from '../../../../shared/poe2/live/way-ahead'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { readPlaying } from '../../../../shared/poe2/windows/playing'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { PhaseStrip } from '../build/PhaseStrip'
import { textsIn } from '../i18n/texts'
import { LevelingTab } from '../leveling/LevelingTab'
import { useLeveling } from '../leveling/leveling-store'
import { pretendLeveling } from '../leveling/pretend-leveling.fixture-data'
import { keepPlayingTold } from '../live/tell-playing'
import { useLive as useLog } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { FollowedStage } from './FollowedStage'
import { useLive } from './live-character'
import { usePath } from './path-of-build'
import { BuildTreeScreen } from '../screens/BuildTreeScreen'
import { PlayingNext } from './PlayingNext'
import { PlayingNumbers } from './PlayingNumbers'
import { PlayingProgress } from './PlayingProgress'
import { PRETEND_BUILD } from './pretend-build.fixture-data'
import { usePlaying } from './use-playing'
import { usePointAhead } from './use-point-ahead'

vi.mock('../tree/use-tree-data', () => ({
  useTreeData: (version: string | null) => (version === null ? null : tree),
  treeOf: () => Promise.resolve(tree)
}))

/** Nothing is drawn here: only what is said beside it is looked at. */
vi.stubGlobal(
  'Path2D',
  class {
    arc(): void {}
    moveTo(): void {}
    lineTo(): void {}
    closePath(): void {}
    addPath(): void {}
  }
)

const { sets, character: who } = PRETEND_BUILD
const LEVELS = ['Level 1-4', 'Level 5-40', 'Level 41-64', 'Level 80-100']
/** One tree for all the campaign, as a guide that brings it ready, and the whole one at the end. */
const READY = {
  ...PRETEND_BUILD,
  sets: {
    ...sets,
    activeTreeIndex: 4,
    activeItemSetId: '4',
    activeSkillSetId: '4',
    trees: LEVELS.map((title, index) => ({
      ...sets.trees[index === 3 ? 4 : 2]!,
      index: index + 1,
      title
    })),
    items: LEVELS.map((title, at) => ({ ...sets.items[0]!, id: String(at + 1), title })),
    skills: LEVELS.map((title, at) => ({ ...sets.skills[at]!, id: String(at + 1), title }))
  }
}
const KEPT = {
  id: 'new',
  current: true,
  name: 'New',
  label: '',
  characters: [],
  refused: [],
  marked: null,
  className: who.className,
  ascendancy: who.ascendancy,
  owner: { exact: [`x|at ${READY.source.importedAt}`] }
} as unknown as Poe2KeptBuild
const WAY = sets.trees[2]!.nodes
const texts = textsIn('pt')
const { t } = texts
const UNSEEN: LiveState = { ...LIVE_OFF, on: true, saidBuild: 'new' }

const told = (level: number, count: number): Poe2LiveCharacter => ({
  level,
  taken: WAY.slice(0, count),
  source: 'game-log',
  at: null
})
const isPassive = (id: number): boolean => {
  const node = (tree.nodes as Record<string, { kind: string; ascendancy?: string }>)[String(id)]
  return node !== undefined && !node.ascendancy && !node.kind.endsWith('start')
}

let stop: () => void
beforeEach(() => {
  localStorage.clear()
  Object.assign(window, { api: { poe2Live: {} } })
  usePoe2Preferences.setState({ character: 'build', language: 'pt' })
  useBuild.setState({ build: READY, selection: savedSelection(READY), loaded: true })
  useKeptBuilds.setState({ kept: [KEPT] })
  useLive.setState({ game: null, byHand: {} })
  useLog.setState({ state: null })
  useLeveling.setState({ plan: null, isRead: false })
  stop = keepPlayingTold()
})
afterEach(() => {
  stop()
  cleanup()
})

it('says of each stage only the points somebody can have by its end', () => {
  render(<PhaseStrip detailed />)
  const all = screen.getAllByRole('button').map((one) => one.textContent)
  const [first, second] = [WAY, sets.trees[4]!.nodes].map((ids) => ids.filter(isPassive).length)
  // Three of the levels up to the fourth, and none of the campaign yet.
  expect(all[0]).toContain('3 pontos')
  // Thirty-nine and ten of the campaign: still not the whole tree of the guide.
  expect(all[1]).toContain('49 pontos')
  expect(all[2]).toContain(`${first} pontos`)
  expect(all[3]).toContain(`${second} pontos`)
})

it('counts to the end of the stage only what its levels give, in the same order as before', () => {
  const count = (level: number, taken: number): PlayingView['tree'] => {
    useLive.setState({ game: told(level, taken) })
    const { view } = renderHook(usePlaying).result.current
    cleanup()
    return view!.tree
  }
  const own = WAY.slice(0, 2).filter(isPassive).length
  const before = count(2, 2)!
  expect(before).toMatchObject({ count: own, stage: 0, goal: 0, left: 3 - own })
  expect(before.ahead.length).toBeGreaterThan(40)
  // All that fits is taken: what is missing is of the next stage, and never "nothing".
  const three = WAY.findIndex((_, at) => WAY.slice(0, at).filter(isPassive).length === 3)
  const full = count(4, three)!
  expect(full).toMatchObject({ count: 3, stage: 0, goal: 1 })
  expect(full.left).toBeGreaterThan(0)
})

it('tells the AI the same number', () => {
  // The way is told only on the tree the game has now.
  const now = TREE_NOW!
  const game = { ...tree, version: now } as unknown as Poe2CompactTree
  const trees = READY.sets.trees.map((one) => ({ ...one, treeVersion: now }))
  const build = { ...READY, sets: { ...READY.sets, trees } }
  const three = WAY.findIndex((_, at) => WAY.slice(0, at).filter(isPassive).length === 3)
  const leftAt = (level: number, count: number): number => {
    const owner = { taken: WAY.slice(0, count), level, className: null }
    const goal = goalOf(build, game, owner)!
    return missingOf(build, game, goal).left
  }
  expect(leftAt(4, three)).toBe(0)
  expect(leftAt(30, three)).toBe(46)
})

function Panel(): React.JSX.Element | null {
  const { view, act: press } = usePlaying()
  return view && <Shown view={view} press={press} />
}
function Shown(props: {
  view: PlayingView
  press: ReturnType<typeof usePlaying>['act']
}): React.JSX.Element {
  const part = { view: readPlaying(props.view)!, texts, act: props.press }
  const ahead = usePointAhead(part, undefined)
  return (
    <>
      <FollowedStage />
      <PlayingNext {...part} ahead={ahead} ascendancy={null} />
      <PlayingProgress {...part} />
    </>
  )
}

it('begins at the beginning while the game showed no character of this build', () => {
  useLog.setState({ state: UNSEEN })
  render(<Panel />)
  const said = document.body.textContent!
  expect(said).toContain(t('playBeginning'))
  expect(said).not.toContain('80–100')
  // The first point, and what makes the app know who plays: nothing says that they are at level 1.
  expect(document.querySelector('.pl-title')).not.toBeNull()
  expect(screen.getByText(t('liveNotSeenYet'))).toBeTruthy()
  expect(screen.getByText(t('notInformed'))).toBeTruthy()
  expect(useBuild.getState().selection?.treeIndex).toBe(1)
  // A level alone may be of anybody beside them in the game.
  for (const language of ['pt', 'en'] as const) {
    for (const key of ['liveNotSeenYet', 'liveNotSeenOther', 'besideNone'] as const) {
      expect(textsIn(language).t(key)).not.toMatch(/subir|suba|level up/i)
    }
  }
})

it('says the same step as Leveling before the first point, and that nobody was seen yet', async () => {
  const plan = await pretendLeveling({ act: 1, done: 0 }).get()
  useLeveling.setState({ plan, isRead: true })
  const saidIn = (state: LiveState | null, game: Poe2LiveCharacter | null = null): PlayingView => {
    useLog.setState({ state })
    useLive.setState({ game })
    const { view } = renderHook(usePlaying).result.current
    cleanup()
    return view!
  }
  const { road, level, following, tree: shown } = saidIn(UNSEEN)
  render(<LevelingTab />)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(road?.name)
  const [act] = road!.eyebrow!.split(' · ')
  expect(document.querySelector('.po-title > p')?.textContent).toContain(act)
  expect({ level, following }).toEqual({ level: null, following: false })
  expect(shown).toMatchObject({ begins: true, doubt: t('liveNotSeenYet') })
  cleanup()
  // Following nobody, the app does not know that there is no point.
  expect(saidIn(LIVE_OFF).road).toBeUndefined()
  // With the first point the character is known, and the next one is the title again.
  const known = saidIn(null, told(3, 1))
  expect(known).toMatchObject({ level: 3, following: true })
  expect(known.road).toBeUndefined()
})

it('counts in the Tree what fits the stage, and says that the drawing is the target', () => {
  render(<BuildTreeScreen />)
  const count = (): string => document.querySelector('.tree-notes .count')!.textContent!
  const look = (stage: number): void =>
    act(() => document.querySelectorAll<HTMLElement>('.phases button')[stage]!.click())
  const [whole, last] = [WAY, sets.trees[4]!.nodes].map((ids) => ids.filter(isPassive).length)
  look(0)
  expect(count()).toMatch(/^3 pontos/)
  expect(count()).toContain(t('pointsDrawn', { n: whole! }))
  look(1)
  expect(count()).toMatch(/^49 pontos/)
  // Where all of it fits there is nothing to explain.
  look(3)
  expect(count()).toMatch(new RegExp(`^${last} pontos`))
  expect(count()).not.toContain('desenho')
})

it('never takes back to the beginning a build whose character the game knows', () => {
  const stageOf = (state: LiveState, kept = KEPT): number | undefined => {
    act(() => {
      useKeptBuilds.setState({ kept: [kept] })
      useBuild.setState({ selection: savedSelection(READY) })
      useLog.setState({ state })
    })
    const { result } = renderHook(usePath)
    const { stage, begins } = result.current!
    cleanup()
    return begins ? -1 : stage?.selection.treeIndex
  }
  const last = { id: 'ana', className: null, level: 90, points: 100 }
  const playing = { ...LIVE_OFF, on: true, character: told(90, WAY.length), characters: [last] }
  expect(stageOf(playing)).toBe(4)
  // Reading, out of reach, turned off, or with another one last played: they are still at the end.
  expect(stageOf({ ...LIVE_OFF, on: true, isReading: true })).toBe(4)
  expect(stageOf({ ...LIVE_OFF, on: true, trouble: 'no-game' })).toBe(4)
  expect(stageOf(LIVE_OFF)).toBe(4)
  expect(stageOf(UNSEEN, { ...KEPT, characters: ['ana'] })).toBe(4)
  expect(stageOf({ ...UNSEEN, characters: [last] })).toBe(4)
  expect(stageOf(UNSEEN)).toBe(-1)
})

it('names no stage while it only asks how many points the person has', () => {
  render(<Panel />)
  expect(screen.getByRole('heading', { name: t('playHowMany') })).toBeTruthy()
  expect(document.querySelector('.eyebrow')?.textContent).toBe(t('playing'))
})

it('says once that the numbers are being worked out, and not in each place', () => {
  const ids = ['life', 'shield', 'mana', 'spirit', 'fire', 'cold', 'lightning', 'chaos'] as const
  const numbers = ids.map((id) => ({ id, value: null, of: null, short: false }))
  const view = { numbers, numbersNote: null, calculating: true } as unknown as PlayingView
  render(<PlayingNumbers view={view} texts={texts} act={() => {}} />)
  expect(screen.getAllByText(t('calculating'))).toHaveLength(1)
  // The Spirit is here only while it lacks.
  expect(document.querySelectorAll('dd')).toHaveLength(7)
})
