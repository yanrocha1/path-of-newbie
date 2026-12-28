import { afterEach, beforeEach, expect, it } from 'vitest'
import { atlasTold } from '../../../../shared/poe2/atlas/atlas-told'
import { atlasWithin, onlyWayTo, planSteps, stepsLeft } from '../../../../shared/poe2/atlas'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { answerAtlas } from './atlas-answers'
import { useAtlasData } from './atlas-data'
import { toldByGame, withGameLines } from './atlas-from-game'
import { changeAtlas, treeProgress, undoAtlas } from './atlas-progress'
import { goBack, makeByApp, offerRoute, putInUse, undoMade } from './atlas-routes'
import { EMPTY_TREE, NO_PROFILE } from './atlas-saved'
import {
  atlasOnDisk,
  chooseAtlas,
  currentAtlas,
  currentAtlasId,
  useAtlasStore
} from './atlas-store'
import { bothAtlases } from './both-atlases.test-support'
import { followGameInAtlas } from './follow-game'
import { useLeague } from './game-in-atlas'
import { build, line, MONK, person, say, show, WITCH } from './game-lines.test-support'
import { setOtherLeague, setSameLeague } from './other-league'
import { openPointsAgain, pretendPointsFile } from './pretend-points-file.test-support'

const both = bothAtlases()
const main = both.pt.trees[0]!
const MECHANICS = both.pt.trees.filter(({ kind }) => kind === 'mechanic').map(({ id }) => id)
const RANGER = build('C.xml', 'Ranger')
const ALL = [WITCH, MONK, RANGER]
const ANA = person('ana')
const RUI = person('rui', 'monk')
const LIA = person('lia', 'ranger')
const placed = (tree = 'main') => treeProgress(tree).placed
const sorted = (points: readonly number[]) => [...points].sort((a, b) => a - b)
const league = () => useLeague.getState()
const steps = (tree = 'main') => planSteps(treeProgress(tree).plan).map(({ point }) => point)
const next = () => {
  const state = treeProgress('main')
  return stepsLeft(main, planSteps(state.plan), { ...state, told: toldByGame(state) })[0]
}
const later = (one: ReturnType<typeof line>, day: string) => ({
  ...one,
  at: one.at.replace('2026/12/01', day)
})

/** Eighteen points in the order of the route, taken by the two by turns: 8 by Rui, 10 by Ana. */
const OF_RUI = [0, 3, 4, 7, 8, 11, 12, 15]
let P: readonly number[]
let ruis: readonly number[]
let anas: readonly number[]
const eighteen = () =>
  P.slice(0, 18).map((point, at) => line(point, at + 1, OF_RUI.includes(at) ? 'rui' : 'ana'))

let stop: () => void
function open(): void {
  pretendPointsFile()
  useLive.setState({ state: null })
  useAtlasData.setState({ atlas: both.pt, both, pointsRead: true })
  usePoe2Preferences.setState({ language: 'pt', spoilers: false, character: 'build' })
  stop = followGameInAtlas()
  show(WITCH, ALL)
  P = steps().filter((point) => main.nodes[String(point)]?.point !== 'free')
  ruis = OF_RUI.map((at) => P[at]!)
  anas = P.slice(0, 18).filter((point) => !ruis.includes(point))
}
beforeEach(open)
afterEach(() => stop())

it('shows the points of all the characters with any of their builds, with nobody asked', async () => {
  say(eighteen(), [ANA, RUI])
  for (const one of [WITCH, MONK, WITCH, MONK]) {
    show(one, ALL)
    expect(sorted(placed())).toEqual(sorted(P.slice(0, 18)))
    expect(next()).toBe(P[18])
    expect(league()).toMatchObject({ isShared: true, isAlone: false })
  }
  await atlasOnDisk()
  openPointsAgain()
  say([...eighteen(), line(P[18]!, 30, 'rui'), line(P[19]!, 31, null)], [RUI, ANA])
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 20)))
})

it('does it in the seven trees, and tells the AI the same with either build', () => {
  const firsts = both.pt.trees.map((tree) => {
    const point = Object.values(tree.nodes).find(
      ({ id, point: kind }) =>
        kind !== 'start' && kind !== 'free' && onlyWayTo(tree, [], id, new Set())?.length === 0
    )!
    return { tree: tree.id, point: point.id }
  })
  expect(firsts).toHaveLength(7)
  say(
    firsts.map((one, at) => ({ ...line(one.point, at + 1, at % 2 ? 'rui' : 'ana'), ...one })),
    [ANA, RUI]
  )
  const told = () =>
    atlasTold(atlasWithin(both.pt, false), (id) => {
      const state = treeProgress(id)
      return { ...state, told: toldByGame(state), steps: planSteps(state.plan) }
    })
  const first = told()
  expect(firsts.map(({ tree }) => placed(tree).length)).toEqual(firsts.map(() => 1))
  expect(first.match(/"pointsPlaced":1/g)).toHaveLength(7)
  show(MONK, ALL)
  expect(told()).toBe(first)
})

it('goes on from where the others are with a new character: points, route, answers and next one', () => {
  changeAtlas('main', { placed: [P[0]!] })
  makeByApp(MECHANICS[0]!)
  answerAtlas({ profile: { ...NO_PROFILE, clear: 'fast' }, goals: ['currency'] })
  say([line(P[1]!, 1)], [ANA])
  const [route, after] = [steps(MECHANICS[0]), next()]
  expect(route.length).toBeGreaterThan(0)
  // Lia has no point yet, and then no character at all plays the build.
  for (const people of [[LIA, ANA], [ANA]]) {
    show(RANGER, ALL)
    say([line(P[1]!, 1)], people)
    expect(sorted(placed())).toEqual(sorted(P.slice(0, 2)))
    expect(steps(MECHANICS[0])).toEqual(route)
    expect(next()).toBe(after)
    expect(currentAtlas().answers).toMatchObject({
      goals: ['currency'],
      profile: { clear: 'fast' }
    })
  }
})

it('keeps apart who took a point again that nobody gave back: it is another league', () => {
  const old = [line(P[0]!, 1, 'rui'), line(P[1]!, 2, 'rui')]
  say(old, [RUI])
  show(MONK, ALL)
  expect(placed()).toEqual(P.slice(0, 2))
  // Until something shows it, whoever comes is of the same league.
  show(WITCH, ALL)
  say([...old, line(P[2]!, 20)], [ANA, RUI])
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 3)))
  say([...old, line(P[2]!, 20), line(P[0]!, 21)], [ANA, RUI])
  expect(sorted(placed())).toEqual(sorted([P[0]!, P[2]!]))
  expect(league()).toMatchObject({ isShared: false, isAlone: true })
  show(MONK, ALL)
  expect(placed()).toEqual(P.slice(0, 2))
})

it('takes for one league a point given back, by any of them, before it was taken again', () => {
  const lines = [line(P[0]!, 1, 'rui'), line(P[1]!, 2, 'rui'), line(P[0]!, 19, 'rui', false)]
  say([...lines, line(P[0]!, 21)], [ANA, RUI])
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 2)))
  expect(league().isShared).toBe(true)
})

/** Every order in which two characters of one league may take a point and give it back, up to five times. */
const TURNS = (() => {
  type Turn = readonly [who: string, taken: boolean]
  const all: (readonly Turn[])[] = []
  const go = (turns: readonly Turn[]): void => {
    for (const who of turns.length < 5 ? ['ana', 'rui'] : []) {
      const more = [...turns, [who, turns.length % 2 === 0] as const]
      all.push(more)
      go(more)
    }
  }
  go([])
  return all
})()

it('never takes for two leagues a point taken and given back by turns in one', () => {
  expect(TURNS).toHaveLength(62)
  const split = TURNS.filter((turns) => {
    // The log keeps only the last time each one took it, and the last time each gave it back.
    const last = new Map(
      turns.map(([who, taken], at) => [`${who} ${taken}`, line(P[0]!, at + 10, who, taken)])
    )
    stop()
    open()
    say([line(P[1]!, 1, 'rui'), line(P[2]!, 2), ...last.values()], [ANA, RUI])
    return league().strangers.length > 0
  })
  expect(split).toEqual([])
})

it('takes for one league whose points only reach the start through the points of the other', () => {
  const far = both.pt.trees
    .flatMap((tree) =>
      Object.values(tree.nodes).map(({ id }) => ({
        tree: tree.id,
        way: [...(onlyWayTo(tree, [], id, new Set()) ?? []), id]
      }))
    )
    .find(({ way }) => way.length > 2)!
  const [first, second, third] = far.way
  const on = (...all: Parameters<typeof line>) => ({ ...line(...all), tree: far.tree })
  const lost = [on(first!, 1, 'rui'), on(second!, 2, 'rui')]
  // Rui gave the first one back and Ana took it, but the log lost that.
  say([...lost, on(third!, 3), on(first!, 4)], [ANA, RUI])
  expect(league().strangers).toEqual([])
  expect(sorted(placed(far.tree))).toEqual(sorted([first!, second!, third!]))
  // With a way of her own, it is another Atlas.
  say([...lost, on(first!, 4), on(second!, 5), on(third!, 6)], [ANA, RUI])
  expect(league().strangers).toEqual(['rui'])
})

it('keeps two of a new league apart from one of the old, who had the points one of them leans on', () => {
  const old = P.slice(0, 12).map((point, at) => line(point, at + 1, 'rui'))
  const now = P.slice(0, 6).map((point, at) => line(point, at + 30, at < 3 ? 'ana' : 'lia'))
  for (const people of [
    [ANA, LIA, RUI],
    [LIA, RUI, ANA],
    [RUI, LIA, ANA]
  ]) {
    for (const [one, count] of [
      [WITCH, 6],
      [RANGER, 6],
      [MONK, 12]
    ] as const) {
      stop()
      open()
      show(one, ALL)
      say([...old, ...now], people)
      expect(placed()).toHaveLength(count)
    }
  }
})

it('goes on with the new league when the same build is played in it, and loses nothing of the old', async () => {
  const BIA = person('bia')
  const old = [line(P[0]!, 1), line(P[1]!, 2)]
  say(old, [ANA])
  changeAtlas('main', { placed: [...placed(), P[5]!] })
  const now = [...old, line(P[0]!, 20, 'bia'), line(P[2]!, 21, 'bia')]
  say(now, [BIA, ANA])
  // What the person marked by themself is never taken out.
  expect(sorted(placed())).toEqual(sorted([P[0]!, P[2]!, P[5]!]))
  say(now, [ANA, BIA])
  expect(sorted(placed())).toEqual(sorted([P[0]!, P[1]!, P[5]!]))
  // The same with a log that no longer has the old one.
  await atlasOnDisk()
  openPointsAgain()
  say(now.slice(2), [BIA])
  expect(sorted(placed())).toEqual(sorted([P[0]!, P[2]!, P[5]!]))
})

it('takes one far in time for one of the earlier league, when the points do not tell', () => {
  const rui = [line(P[0]!, 1, 'rui'), line(P[1]!, 2, 'rui')].map((one) => later(one, '2026/08/01'))
  const lia = [later(line(P[9]!, 3, 'lia'), '2026/08/02')]
  say([...rui, ...lia, line(P[0]!, 1)], [ANA, LIA, RUI])
  expect(placed()).toEqual([P[0]])
  expect(league().strangers).toEqual(['lia', 'rui'])
  // Of the same days, only the points tell.
  say(
    [...rui, later(lia[0]!, '2026/12/01'), { ...lia[0]!, at: line(0, 0).at }, line(P[0]!, 1)],
    [ANA, LIA, RUI]
  )
  expect(league().strangers).toEqual(['rui'])
})

it('keeps as they were who had said yes, and who had said no', () => {
  // One Atlas for the two builds, as the yes of 0.10.1 left it.
  changeAtlas('main', { placed: [P[0]!] })
  const id = currentAtlasId()
  show(MONK, ALL)
  chooseAtlas(id)
  const { atlases } = useAtlasStore.getState()
  useAtlasStore.setState({
    atlases: { ...atlases, [id]: { ...atlases[id]!, players: ['ana', 'rui'] } }
  })
  // Even with a point taken again: they said it.
  say([...eighteen(), line(P[0]!, 40)], [ANA, RUI])
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 18)))
  show(WITCH, ALL)
  expect(currentAtlasId()).toBe(id)
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 18)))
})

it('keeps apart who had said no, until they say it is the same league', async () => {
  useAtlasStore.setState({ apart: { ana: ['rui'], rui: ['ana'] } })
  const lines = eighteen()
  say(lines, [ANA, RUI])
  expect(sorted(placed())).toEqual(sorted(anas))
  show(MONK, ALL)
  expect(placed()).toEqual(expect.arrayContaining([...ruis]))
  expect(placed()).not.toEqual(expect.arrayContaining([...anas]))
  expect(league().isAlone).toBe(true)
  setSameLeague()
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 18)))
  await atlasOnDisk()
  openPointsAgain()
  say([...lines], [ANA, RUI])
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 18)))
})

it('sets one character apart with a click, and brings it back, with no point lost', async () => {
  changeAtlas('main', { placed: [P[20]!] })
  show(MONK, ALL)
  changeAtlas('main', { placed: [...placed(), P[21]!] })
  say(eighteen(), [ANA, RUI])
  const whole = sorted([...P.slice(0, 18), P[20]!, P[21]!])
  expect(sorted(placed())).toEqual(whole)

  setOtherLeague()
  expect(sorted(placed())).toEqual(sorted([...ruis, P[21]!]))
  expect(league()).toMatchObject({ isShared: false, isAlone: true })
  show(WITCH, ALL)
  expect(sorted(placed())).toEqual(sorted([...anas, P[20]!]))
  await atlasOnDisk()
  openPointsAgain()
  say(eighteen(), [ANA, RUI])
  expect(sorted(placed())).toEqual(sorted([...anas, P[20]!]))
  // Also with the app not reading the game.
  useLive.setState({ state: null })
  expect(sorted(placed())).toEqual(sorted([...anas, P[20]!]))

  show(MONK, ALL)
  expect(sorted(placed())).toEqual(sorted([...ruis, P[21]!]))
  setSameLeague()
  expect(sorted(placed())).toEqual(whole)
  show(WITCH, ALL)
  say(eighteen(), [ANA, RUI])
  expect(sorted(placed())).toEqual(whole)
})

it('sets apart one of two builds that had one Atlas, and leaves the other as it was', () => {
  changeAtlas('main', { placed: [P[20]!] })
  const id = currentAtlasId()
  show(MONK, ALL)
  chooseAtlas(id)
  say(eighteen(), [ANA, RUI])
  setOtherLeague()
  expect(currentAtlasId()).not.toBe(id)
  expect(sorted(placed())).toEqual(sorted(ruis))
  expect(JSON.stringify(useAtlasStore.getState().atlases[currentAtlasId()])).not.toContain('|ana')
  show(WITCH, ALL)
  expect(sorted(placed())).toEqual(sorted([...anas, P[20]!]))
  show(MONK, ALL)
  setSameLeague()
  expect(sorted(placed())).toEqual(sorted([...P.slice(0, 18), P[20]!]))
})

it('lets the person say it is the same league when the points say it is not', () => {
  const lines = [line(P[0]!, 1, 'rui'), line(P[1]!, 2, 'rui'), line(P[0]!, 20)]
  say(lines, [ANA, RUI])
  expect(placed()).toEqual([P[0]])
  setSameLeague()
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 2)))
  show(MONK, ALL)
  expect(sorted(placed())).toEqual(sorted(P.slice(0, 2)))
})

it('shares what is marked by hand, and takes out of all what is taken out with any', () => {
  changeAtlas('main', { placed: [P[0]!, P[1]!] })
  say([line(P[2]!, 1)], [ANA, RUI])
  show(MONK, ALL)
  expect(placed()).toHaveLength(3)
  changeAtlas('main', { placed: [P[0]!, P[2]!, P[3]!] })
  show(WITCH, ALL)
  expect(sorted(placed())).toEqual(sorted([P[0]!, P[2]!, P[3]!]))
  // An undo of the monk brings back only what the monk had changed.
  changeAtlas('main', { placed: [...placed(), P[4]!] })
  show(MONK, ALL)
  undoAtlas('main')
  expect(sorted(placed())).toEqual(sorted([P[0]!, P[1]!, P[2]!, P[4]!]))
  show(WITCH, ALL)
  expect(sorted(placed())).toEqual(sorted([P[0]!, P[1]!, P[2]!, P[4]!]))
})

it('does not bring back, with another build, a point the person took out', () => {
  say(eighteen(), [ANA, RUI])
  show(MONK, ALL)
  changeAtlas('main', { placed: placed().filter((point) => point !== P[1]) })
  for (const one of [WITCH, MONK, RANGER, WITCH]) {
    show(one, ALL)
    say(eighteen(), [ANA, RUI])
    expect(placed()).toHaveLength(17)
    expect(placed()).not.toContain(P[1])
  }
})

it('has one route for the league, and another only for the character it was chosen with', () => {
  say([line(P[0]!, 1)], [ANA, RUI])
  makeByApp(MECHANICS[0]!)
  show(MONK, ALL)
  const ofLeague = steps(MECHANICS[0])
  expect(ofLeague.length).toBeGreaterThan(1)

  // A change to the route of the league is of all.
  const plan = treeProgress(MECHANICS[0]!).plan!
  changeAtlas(MECHANICS[0]!, { plan: { ...plan, parts: [{ steps: planSteps(plan).slice(1) }] } })
  show(WITCH, ALL)
  expect(steps(MECHANICS[0])).toEqual(ofLeague.slice(1))
  show(MONK, ALL)
  undoAtlas(MECHANICS[0]!)
  show(WITCH, ALL)
  expect(steps(MECHANICS[0])).toEqual(ofLeague)

  // Another one chosen is not.
  show(MONK, ALL)
  makeByApp(MECHANICS[1]!)
  expect(steps(MECHANICS[1]).length).toBeGreaterThan(0)
  show(WITCH, ALL)
  expect(steps(MECHANICS[1])).toEqual([])
  expect(steps(MECHANICS[0])).toEqual(ofLeague)

  // Back at the one of the league, the monk follows it again.
  show(MONK, ALL)
  goBack()
  expect(steps(MECHANICS[1])).toEqual([])
  show(WITCH, ALL)
  undoMade()
  show(MONK, ALL)
  expect(steps(MECHANICS[0])).toEqual([])
})

it('keeps the route each one already had, and gives a new one the last chosen', () => {
  const route = (tree: string) => {
    const made = {
      tree,
      name: { text: tree },
      origin: 'own' as const,
      parts: [{ steps: [{ point: 1 }] }]
    }
    putInUse(offerRoute({ name: made.name, plans: { [tree]: made }, changed: [tree] }, 'ai'))
  }
  stop()
  route(MECHANICS[0]!)
  show(MONK, ALL)
  route(MECHANICS[1]!)
  const { atlases } = useAtlasStore.getState()
  const ids = Object.keys(atlases)
  useAtlasStore.setState({
    atlases: Object.fromEntries(
      ids.map((id, at) => [id, { ...atlases[id]!, routeAt: `2026-12-0${at + 1}T00:00:00Z` }])
    )
  })
  stop = followGameInAtlas()
  const has = () => MECHANICS.filter((tree) => steps(tree).length > 0)
  expect(has()).toEqual([MECHANICS[1]])
  show(WITCH, ALL)
  expect(has()).toEqual([MECHANICS[0]])
  show(RANGER, ALL)
  expect(has()).toEqual([MECHANICS[1]])
})

it('knows the same character by another key', async () => {
  const lines = [line(P[0]!, 1), line(P[1]!, 2)]
  say(lines, [ANA])
  changeAtlas('main', { placed: [P[0]!] })
  await atlasOnDisk()
  openPointsAgain()
  say(
    lines.map((one) => ({ ...one, who: 'ana-2' })),
    [person('ana-2')]
  )
  expect(league().strangers).toEqual([])
  expect(placed()).toEqual([P[0]])
})

it('marks a point of nobody known only when all who may have taken it have this Atlas', () => {
  const unknown = line(P[18]!, 30, null)
  show(MONK, ALL)
  setOtherLeague()
  say([...eighteen(), unknown], [RUI, ANA])
  expect(placed()).not.toContain(P[18])
  setSameLeague()
  expect(placed()).toContain(P[18])
})

it('never gives a point an older date when it is the way to another', () => {
  const { tree, id, way } = both.pt.trees
    .flatMap((one) =>
      Object.values(one.nodes).map((node) => ({
        tree: one,
        id: node.id,
        way: onlyWayTo(one, [], node.id, new Set()) ?? []
      }))
    )
    .find((one) => one.way.length > 1)!
  const [near, between] = way
  const newer = `+${line(near!, 9).at}|ana`
  const far = { ...line(id, 5), tree: tree.id }
  const after = withGameLines(tree, { ...EMPTY_TREE, game: { [near!]: newer } }, [far])
  expect(after.placed).toEqual([...way, id])
  expect(after.game?.[near!]).toBe(newer)
  expect(after.game?.[between!]).toBe(`+${far.at}|`)
})

it('fills the answers missing here with the ones of the others, and never changes one', () => {
  show(MONK, ALL)
  answerAtlas({ goals: ['bosses'], profile: { ...NO_PROFILE, clear: 'slow', survival: 'sturdy' } })
  show(WITCH, ALL)
  answerAtlas({ goals: [], profile: { ...currentAtlas().answers.profile, clear: 'fast' } })
  expect(currentAtlas().answers).toEqual({
    goals: ['bosses'],
    profile: { ...NO_PROFILE, clear: 'fast', survival: 'sturdy' }
  })
  show(MONK, ALL)
  expect(currentAtlas().answers.profile.clear).toBe('slow')
})
