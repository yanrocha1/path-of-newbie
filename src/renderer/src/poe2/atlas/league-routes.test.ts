import { afterEach, beforeEach, expect, it } from 'vitest'
import { planSteps } from '../../../../shared/poe2/atlas'
import { routeIn } from '../../../../shared/poe2/atlas-tools/route-receipt'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { answerAi } from './answer-ai'
import { useAtlasData } from './atlas-data'
import { changeAtlas, treeProgress } from './atlas-progress'
import { useCampaign } from './campaign'
import { canGoBack, goBack, makeByApp, putInUse, undoMade } from './atlas-routes'
import { atlasOnDisk, currentAtlas, currentAtlasId, useAtlasStore } from './atlas-store'
import { bothAtlases } from './both-atlases.test-support'
import { followGameInAtlas } from './follow-game'
import { build, line, MONK, person, say, show, WITCH } from './game-lines.test-support'
import { handRoute } from './league-routes'
import { openPointsAgain, pretendPointsFile } from './pretend-points-file.test-support'

const both = bothAtlases()
const [ONE, TWO, THREE] = both.pt.trees.flatMap(({ id, kind }) => (kind === 'mechanic' ? [id] : []))
const RANGER = build('C.xml', 'Ranger')
const ALL = [WITCH, MONK, RANGER]
const steps = (tree: string) => planSteps(treeProgress(tree).plan).map(({ point }) => point)
const kept = () => useAtlasStore.getState().atlases[currentAtlasId()]!
/** The routes with this plan that are not in use here. */
const listed = (text: string) => {
  const { routes = [], route: used } = currentAtlas()
  return routes.filter(
    ({ id, plans }) => id !== used && Object.values(plans).some(({ name }) => name.text === text)
  )
}

/** Drawn by the person, step by step: no route the app has a record of. */
function draw(tree: string, count: number, text: string): void {
  const nodes = Object.values(both.pt.trees.find(({ id }) => id === tree)!.nodes)
  const points = nodes.filter(({ point }) => point !== 'start' && point !== 'free')
  const plan = {
    tree,
    name: { text },
    origin: 'own' as const,
    parts: [{ steps: points.slice(0, count).map(({ id }) => ({ point: id })) }]
  }
  changeAtlas(tree, { plan, passed: [] })
}

let stop: () => void
function open(): void {
  pretendPointsFile()
  useLive.setState({ state: null })
  useAtlasData.setState({ atlas: both.pt, both, pointsRead: true })
  usePoe2Preferences.setState({ language: 'pt', spoilers: false, character: 'build' })
  useCampaign.setState({ answer: 'done' })
  stop = followGameInAtlas()
  show(WITCH, ALL)
}
beforeEach(open)
afterEach(() => stop())

it('keeps within reach the route drawn with a build that left the list', () => {
  draw(ONE!, 6, 'of the witch')
  show(MONK, ALL)
  makeByApp(TWO!)
  draw(ONE!, 4, 'of the monk')
  makeByApp(THREE!)
  show(MONK, [MONK, RANGER])
  const [route, ...more] = listed('of the witch')
  expect(more).toEqual([])
  putInUse(route!.id)
  expect(steps(ONE!)).toHaveLength(6)
})

it('lists the route of another build as it is now, and once', () => {
  makeByApp(ONE!)
  const before = steps(ONE!).length
  show(MONK, ALL)
  makeByApp(TWO!)
  show(WITCH, ALL)
  draw(ONE!, 5, 'changed since')
  expect(before).not.toBe(5)
  show(MONK, ALL)
  expect(listed('changed since')).toHaveLength(1)
  putInUse(listed('changed since')[0]!.id)
  expect(steps(ONE!)).toHaveLength(5)
})

it.each([
  ['made by the app', goBack],
  ['made by the app', undoMade],
  ['drawn by hand', goBack],
  ['drawn by hand', undoMade]
])('goes on with the league again after going back to its route, %s', async (kind, back) => {
  if (kind === 'drawn by hand') {
    draw(ONE!, 8, 'first')
  } else {
    makeByApp(ONE!)
  }
  const ofLeague = steps(ONE!)
  show(MONK, ALL)
  makeByApp(TWO!)
  expect(kept().route).toBeDefined()
  back()
  expect(steps(ONE!)).toEqual(ofLeague)
  expect(steps(TWO!)).toEqual([])
  expect(kept().route).toBeUndefined()
  show(WITCH, ALL)
  draw(ONE!, 3, 'later')
  show(MONK, ALL)
  expect(steps(ONE!)).toHaveLength(3)
  await atlasOnDisk()
  openPointsAgain()
  expect(steps(ONE!)).toHaveLength(3)
})

it('goes on with the league also when its route changed before going back', () => {
  makeByApp(ONE!)
  show(MONK, ALL)
  makeByApp(TWO!)
  show(WITCH, ALL)
  draw(ONE!, 5, 'changed since')
  show(MONK, ALL)
  goBack()
  expect(steps(ONE!)).toHaveLength(5)
  expect(kept().route).toBeUndefined()
})

it('goes back to the route the person had, and the AI names that one', async () => {
  const ask = (args: object) =>
    answerAi({
      tool: 'make_atlas_route',
      args: JSON.stringify(args),
      sessionId: 's',
      words: '',
      mayUse: true
    })
  draw(ONE!, 6, 'of the league')
  const league = handRoute(currentAtlasId())
  show(MONK, ALL)
  expect(currentAtlas().route).toBe(league)
  makeByApp(TWO!)
  const mine = currentAtlas().route!
  const ofMonk = steps(TWO!)
  goBack()
  // The one before is the one made with the monk, whatever the league had before its own.
  expect(canGoBack(currentAtlas())).toBe(true)
  const there = await ask({ back: true })
  expect(there).toMatchObject({ ok: true, used: true })
  expect(currentAtlas().route).toBe(mine)
  expect(routeIn(there.head)).toBe(mine)
  expect(steps(TWO!)).toEqual(ofMonk)
  const again = await ask({ back: true })
  expect(currentAtlas().route).toBe(league)
  expect(routeIn(again.head)).toBe(league)
  expect(steps(ONE!)).toHaveLength(6)
})

it('shows the last route chosen, whoever marks a point after it', async () => {
  const seen = () => [steps(ONE!).length, steps(TWO!).length]
  const wait = () => new Promise((resolve) => setTimeout(resolve, 5))
  draw(ONE!, 6, 'of the witch')
  await wait()
  show(MONK, ALL)
  makeByApp(TWO!)
  draw(TWO!, 4, 'of the monk')
  show(RANGER, ALL)
  expect(seen()).toEqual([6, 4])
  await wait()
  show(WITCH, ALL)
  const [point] = steps('main')
  changeAtlas('main', { placed: [point!] })
  show(RANGER, ALL)
  expect(seen()).toEqual([6, 4])
  say([line(point!, 1)], [person('ana')])
  await atlasOnDisk()
  openPointsAgain()
  show(RANGER, ALL)
  expect(seen()).toEqual([6, 4])
  // Changed, it is the last one.
  show(WITCH, ALL)
  draw(ONE!, 5, 'of the witch again')
  show(RANGER, ALL)
  expect(seen()).toEqual([5, 0])
})

it('takes for the moment of the route, in a file from before, the one of the Atlas', async () => {
  draw(ONE!, 6, 'of the witch')
  const id = currentAtlasId()
  const { routeAt: _routeAt, ...old } = kept()
  const at = '2026-12-01T00:00:00.000Z'
  useAtlasStore.setState({ atlases: { [id]: { ...old, at } } })
  changeAtlas('main', { placed: [steps('main')[0]!] })
  expect(kept().at).not.toBe(at)
  expect(kept().routeAt).toBe(at)
  await atlasOnDisk()
  openPointsAgain()
  expect(kept().routeAt).toBe(at)
})
