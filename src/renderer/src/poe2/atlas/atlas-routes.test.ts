// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { planSteps, type AtlasPlan } from '../../../../shared/poe2/atlas'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { routeIn } from '../../../../shared/poe2/atlas-tools/route-receipt'
import { useBuild } from '../build/current-build'
import { currentPlace } from '../chat/chat-place'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { answerAi } from './answer-ai'
import { useAtlasData } from './atlas-data'
import { changeAtlas, placePath, treeProgress, useTreeProgress } from './atlas-progress'
import {
  followRecommended,
  goBack,
  makeByApp,
  offerRoute,
  putInUse,
  undoMade
} from './atlas-routes'
import { atlasOnDisk, currentAtlas, settleAtlas } from './atlas-store'
import { bothAtlases } from './both-atlases.test-support'
import { useCampaign } from './campaign'
import { openPointsAgain, pointsFile, pretendPointsFile } from './pretend-points-file.test-support'
import { useRouteTitle } from './use-atlas-words'

const both = bothAtlases()
/** 75 paid points and the 5 free ones. */
const MAIN = 80
const named = (tree: string, name: string): number =>
  Object.values(both.en.trees.find(({ id }) => id === tree)!.nodes).find(
    (node) => node.name.text === name
  )!.id
const pointsOf = (tree: string): number[] =>
  planSteps(treeProgress(tree).plan).map(({ point }) => point)

const build = (fileName: string, ascendancy: string): Poe2Build => ({
  schemaVersion: 1,
  character: {
    className: 'Tester',
    ascendancy,
    level: 90,
    mainSocketGroup: 1,
    targetVersion: '0_1'
  },
  source: { kind: 'file', importedAt: fileName, fileName },
  sets: {
    items: [],
    activeItemSetId: '1',
    skills: [],
    activeSkillSetId: '1',
    trees: [],
    activeTreeIndex: 1,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: {} },
  notes: { trust: 'untrusted-third-party', text: '' }
})
function open(fileName: string, ascendancy: string): void {
  useBuild.setState({ build: build(fileName, ascendancy), loaded: true })
  settleAtlas()
}
const ask = (wish: object, mayUse = false, sessionId = 'talk') =>
  answerAi({ tool: 'make_atlas_route', args: JSON.stringify(wish), sessionId, words: '', mayUse })
const BREACH = { name: 'Rota de Breach', why: 'Você pediu Breach.', trees: ['breach'] }

beforeEach(() => {
  pretendPointsFile()
  useAtlasData.setState({ atlas: both.pt, both, pointsRead: true })
  useCampaign.setState({ answer: 'done' })
  usePoe2Preferences.setState({ language: 'pt', spoilers: false, character: 'build' })
  open('A.xml', 'One')
})

describe('the recommended order of the main tree', () => {
  it('is there for who never touched it, and is written only when they do something', async () => {
    const steps = pointsOf('main')
    expect(steps).toHaveLength(MAIN)
    expect(steps.slice(0, 2)).toEqual([
      named('main', 'Scattered Relics'),
      named('main', 'Seasonal Blessing')
    ])
    expect(pointsFile.text ?? '').not.toContain('Ordem recomendada')
    placePath(both.pt.trees[0]!, [steps[0]!], [])
    await atlasOnDisk()
    openPointsAgain()
    expect(treeProgress('main').placed).toEqual([steps[0]])
    expect(pointsOf('main')).toEqual(steps)
  })

  it('does not take the place of points or of a route from an older version', async () => {
    const [first] = pointsOf('main')
    const plan: AtlasPlan = {
      tree: 'main',
      name: { text: 'Minha', safe: true },
      origin: 'own',
      parts: [{ steps: [{ point: first! }] }]
    }
    changeAtlas('main', { plan })
    await atlasOnDisk()
    // As the versions before routes wrote it.
    expect(pointsFile.text).not.toContain('"routes"')
    openPointsAgain()
    expect(treeProgress('main').plan?.name.text).toBe('Minha')
    changeAtlas('main', { plan: null, placed: [first!] })
    expect(treeProgress('main').plan).toBeNull()
    followRecommended('main')
    expect(pointsOf('main')).toHaveLength(MAIN - 1)
    goBack()
    expect(treeProgress('main')).toMatchObject({ plan: null, placed: [first] })
  })
})

describe('a route from the conversation', () => {
  it('waits on its card, survives the app being killed, and goes in with one write', async () => {
    const answer = await ask(BREACH)
    expect(answer).toMatchObject({ ok: true, used: false })
    const id = routeIn(answer.head)!
    expect(treeProgress('tree-2').plan).toBeNull()
    await atlasOnDisk()
    openPointsAgain()
    putInUse(id)
    await atlasOnDisk()
    // Killed right after: only what is in the file is there.
    openPointsAgain()
    expect(currentAtlas().route).toBe(id)
    expect(pointsOf('tree-2')).toHaveLength(32)
    expect(pointsOf('main')).toHaveLength(MAIN)
    goBack()
    expect(treeProgress('tree-2').plan).toBeNull()
    expect(pointsOf('main')).toHaveLength(MAIN)
    expect(currentAtlas().routes?.some((route) => route.id === id && !route.offered)).toBe(true)
  })

  it('goes straight in when it may, and the points marked meanwhile stay on the way back', async () => {
    const answer = await ask(BREACH, true)
    expect(answer.used).toBe(true)
    const [first] = pointsOf('tree-2')
    placePath(both.pt.trees[1]!, [first!], [])
    goBack()
    expect(treeProgress('tree-2')).toMatchObject({ plan: null, placed: [first] })
    goBack()
    expect(pointsOf('tree-2')).toHaveLength(32)
  })

  it('goes back when the AI is asked to, with a card when the person did not say it', async () => {
    expect(await ask({ back: true }, true)).toMatchObject({ ok: false, used: false })
    makeByApp('tree-4')
    const ritual = currentAtlas().route!
    await ask(BREACH, true)
    const offered = await ask({ back: 'yes' })
    expect(offered).toMatchObject({ ok: true, used: false })
    expect(routeIn(offered.head)).toBe(ritual)
    expect(pointsOf('tree-2')).toHaveLength(32)
    const done = await ask({ back: true }, true)
    expect(done).toMatchObject({ ok: true, used: true })
    expect(currentAtlas().route).toBe(ritual)
    expect(treeProgress('tree-2').plan).toBeNull()
  })

  it('goes back to having no route, which has no card', async () => {
    usePoe2Preferences.setState({ language: 'pt' })
    useAtlasData.setState({ both: null })
    changeAtlas('main', { plan: null })
    await ask(BREACH, true)
    const offered = await ask({ back: true })
    expect(offered).toMatchObject({ ok: true, used: false })
    expect(routeIn(offered.head)).toBeNull()
    expect(offered.head).toContain('Voltar para a anterior')
  })

  it('used late changes only the trees it was made for', async () => {
    const id = routeIn((await ask(BREACH)).head)!
    makeByApp('tree-4')
    putInUse(id)
    expect(pointsOf('tree-4').length).toBeGreaterThan(0)
    expect(pointsOf('tree-2')).toHaveLength(32)
  })

  it('never lands in the Atlas of another build', async () => {
    const place = currentPlace().id
    usePoe2Preferences.setState(({ chatBuilds }) => ({
      chatBuilds: { ...chatBuilds, whose: { ...chatBuilds.whose, talk: place } }
    }))
    const id = routeIn((await ask(BREACH)).head)!
    open('B.xml', 'Two')
    putInUse(id)
    expect(await ask(BREACH, true)).toMatchObject({ ok: false, used: false })
    expect(currentAtlas().route).toBeUndefined()
    expect(treeProgress('tree-2').plan).toBeNull()
    open('A.xml', 'One')
    expect(currentAtlas().routes?.map((route) => route.id)).toEqual([id])
  })

  it('keeps what a hidden name says out of the answer', async () => {
    const hidden = both.pt.trees
      .flatMap(({ nodes }) => Object.values(nodes))
      .find(({ name, id }) => !name.safe && both.pt.trees[6]!.nodes[String(id)])!
    const answer = await ask({ ...BREACH, name: hidden.name.text, why: hidden.name.text })
    expect(answer.ok).toBe(true)
    expect(answer.head + answer.data).not.toContain(hidden.name.text)
    expect(currentAtlas().routes?.at(-1)?.name.safe).toBeUndefined()
  })
})

const IN_PT = 'Mais monstros mágicos, sem dar poder extra a eles.'
const IN_EN = 'More magic monsters, without giving them extra power.'

it('says what the app wrote in a kept route in the language the app is in now', async () => {
  // Kept on the disk in Portuguese: the order of the main tree, the app's route, and one of the AI.
  makeByApp('tree-2')
  const id = offerRoute(
    { name: { text: 'Rota de Fenda e Ritual', safe: true }, plans: {}, changed: [] },
    'ai'
  )
  await atlasOnDisk()
  openPointsAgain()
  const { result } = renderHook(() => {
    const { plan } = useTreeProgress('main')
    const titleOf = useRouteTitle()
    const reasons = planSteps(plan).flatMap(({ reason }) => reason?.text ?? [])
    return { name: plan?.name.text, reasons, all: currentAtlas().routes?.map(titleOf) }
  })
  const inPt = {
    name: 'Ordem recomendada',
    all: ['Rota de Fenda', 'Ordem recomendada', 'Rota de Fenda e Ritual']
  }
  expect(result.current).toMatchObject(inPt)
  expect(result.current.reasons.length).toBeGreaterThan(0)
  expect(result.current.reasons).toContain(IN_PT)
  const before = pointsOf('main')
  act(() => {
    usePoe2Preferences.setState({ language: 'en' })
    useAtlasData.setState({ atlas: both.en })
  })
  // What the AI called its own route is not the app's to change.
  expect(result.current).toMatchObject({
    name: 'Recommended order',
    all: ['Breach route', 'Recommended order', 'Rota de Fenda e Ritual']
  })
  expect(result.current.reasons).toContain(IN_EN)
  expect(pointsOf('main')).toEqual(before)
  expect(currentAtlas().routes?.at(-1)?.id).toBe(id)
  act(() => {
    usePoe2Preferences.setState({ language: 'pt' })
    useAtlasData.setState({ atlas: both.pt })
  })
  expect(result.current).toMatchObject(inPt)
})

it('undoes the route of a wrong click whole', () => {
  makeByApp('tree-4')
  expect(pointsOf('tree-4').length).toBeGreaterThan(0)
  undoMade()
  expect(treeProgress('tree-4').plan).toBeNull()
  expect(pointsOf('main')).toHaveLength(MAIN)
  expect(currentAtlas().routes?.some(({ name }) => name.text.includes('Ritual'))).toBe(false)
})

it('drops the oldest cards and never a route that was used', () => {
  makeByApp('tree-4')
  const used = currentAtlas().route!
  for (let n = 0; n < 60; n += 1) {
    offerRoute({ name: { text: `R${n}`, safe: true }, plans: {}, changed: [] }, 'ai')
  }
  const { routes = [] } = currentAtlas()
  expect(routes.filter(({ offered }) => offered)).toHaveLength(20)
  expect(routes.some(({ id }) => id === used)).toBe(true)
})
