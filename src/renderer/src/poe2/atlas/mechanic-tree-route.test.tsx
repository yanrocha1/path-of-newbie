// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GlanceChat } from '../../../../shared/poe2/windows/glance'
import { planSteps } from '../../../../shared/poe2/atlas'
import { routeIn } from '../../../../shared/poe2/atlas-tools/route-receipt'
import { useBring } from '../bring/bring-state'
import { usePoe2Preferences, type Poe2Language } from '../preferences/preferences-store'
import { answerAi } from './answer-ai'
import { useAtlasData } from './atlas-data'
import { useAtlasPlace } from './atlas-place'
import { placePath, treeProgress } from './atlas-progress'
import { goBack, makeByApp, offerRoute, putInUse } from './atlas-routes'
import { currentAtlas } from './atlas-store'
import { AtlasTab } from './AtlasTab'
import { bothAtlases } from './both-atlases.test-support'
import { useCampaign } from './campaign'
import { pretendPointsFile } from './pretend-points-file.test-support'
import { RouteOffer } from './RouteOffer'
import { asksWithoutMechanic, treeAsked } from './route-words'
import { useRouteAsked } from './use-route-request'

const account = vi.hoisted(() => ({ blocked: null as string | null }))
const chat = vi.hoisted(() => ({ shown: {} as Partial<GlanceChat> }))
vi.mock('../chat/use-account', () => ({
  useAccount: () => ({ ...account, installed: true, signedIn: true })
}))
vi.mock('../windows/shown-chat', () => ({ useShownChat: () => chat.shown }))
vi.mock('./main/MainMap', () => ({ MainMap: () => null }))

const both = bothAtlases()
const NAMES = {
  pt: ['Principal', 'Fenda', 'Delírio', 'Ritual', 'Expedição', 'Abismo', 'Templo'],
  en: ['Main', 'Breach', 'Delirium', 'Ritual', 'Expedition', 'Abyss', 'Temple']
} as const
const IDS = ['main', 'tree-2', 'tree-3', 'tree-4', 'tree-5', 'tree-6', 'tree-7'] as const
const EVERY = (['pt', 'en'] as const).flatMap((language) =>
  IDS.map((id, index) => ({ language, id, name: NAMES[language][index]! }))
)
const MECHANICS = EVERY.filter(({ id }) => id !== 'main')
const WORDS = {
  pt: {
    say: (name: string) =>
      `Monta a rota da árvore ${name} do Atlas para mim. Mexe só nessa árvore.`,
    better: (name: string) =>
      `Refaz a minha rota da árvore ${name} do Atlas pensando na minha build. Mexe só nessa árvore.`,
    make: (name: string) => `Fazer a rota da árvore ${name}`,
    fresh: (name: string) => `Nova rota da árvore ${name}`,
    improve: (name: string) => `Pedir para a IA melhorar a árvore ${name}`,
    alone: (name: string) => `Montar a rota da árvore ${name} sem a IA`,
    asked: (name: string) => `Pedido da árvore ${name}.`,
    only: (name: string) => `Só a árvore ${name} muda.`,
    done: (name: string) => `Rota em uso na árvore ${name}:`,
    whole: 'Pode fazer o caminho do Atlas para mim.',
    wholeButton: 'Pode fazer o caminho',
    choose: 'Quero escolher o caminho'
  },
  en: {
    say: (name: string) =>
      `Make me a route for the ${name} tree of the Atlas. Change only that tree.`,
    better: (name: string) =>
      `Change my route for the ${name} tree of the Atlas to fit my build better. Change only that tree.`,
    make: (name: string) => `Make the ${name} tree route`,
    fresh: (name: string) => `New ${name} tree route`,
    improve: (name: string) => `Ask the AI to improve the ${name} tree`,
    alone: (name: string) => `Make the ${name} tree route without the AI`,
    asked: (name: string) => `Request for the ${name} tree.`,
    only: (name: string) => `Only the ${name} tree changes.`,
    done: (name: string) => `Route in use in the ${name} tree:`,
    whole: 'Go ahead and make my Atlas route for me.',
    wholeButton: 'You can make the path',
    choose: 'I want to choose the path'
  }
} as const

function open(language: Poe2Language, id: string | null): void {
  usePoe2Preferences.setState({
    language,
    gameLanguage: language,
    spoilers: false,
    character: 'build'
  })
  useAtlasData.setState({ atlas: both[language], both, pointsRead: true })
  useAtlasPlace.setState({ tree: id })
}
const press = (name: string): void => void fireEvent.click(screen.getByRole('button', { name }))
/** The route is among what is not done all the time. */
const openMore = (): void =>
  void fireEvent.click(screen.getByRole('button', { name: /^(Mais|More)$/ }))
const asked = (): string => useBring.getState().asking ?? ''
/** What every tree but this one has: points, route and answers. */
const others = (id: string): object =>
  Object.fromEntries(
    IDS.filter((one) => one !== id).map((one) => {
      const { placed, options, plan, passed } = treeProgress(one)
      return [one, { placed, options, plan, passed }]
    })
  )
const stepsOf = (id: string): number => planSteps(treeProgress(id).plan).length
const answer = (words: string, wish: object, mayUse = true) =>
  answerAi({
    tool: 'make_atlas_route',
    args: JSON.stringify(wish),
    sessionId: 'talk',
    words,
    mayUse
  })
/** Every other tree has a route and one point placed. */
function fillOthers(id: string): void {
  for (const one of IDS) {
    if (one !== id) {
      if (one !== 'main') {
        makeByApp(one)
      }
      const [first] = planSteps(treeProgress(one).plan)
      placePath(
        both.pt.trees.find((tree) => tree.id === one)!,
        [first!.point],
        []
      )
    }
  }
}

beforeEach(() => {
  cleanup()
  account.blocked = null
  chat.shown = { status: 'idle', question: null, answer: null, problem: null }
  pretendPointsFile()
  useBring.setState({ asking: null, askedAlone: false })
  useRouteAsked.setState({ sent: null, tree: null })
  useCampaign.setState({ answer: 'done' })
})

describe.each(MECHANICS)('the $name tree in $language', ({ language, id, name }) => {
  const say = WORDS[language]

  it('asks for its own route by name, with every button, also from the choice of a mechanic', () => {
    open(language, id)
    const { unmount } = render(<AtlasTab />)
    press(say.make(name))
    expect(asked()).toBe(say.say(name))
    act(() => makeByApp(id))
    openMore()
    press(say.improve(name))
    expect(asked()).toBe(say.better(name))
    press(say.fresh(name))
    press(say.make(name))
    expect(asked()).toBe(say.say(name))
    expect(screen.queryByRole('button', { name: say.wholeButton })).toBeNull()
    unmount()
    open(language, null)
    render(<AtlasTab />)
    openMore()
    press(language === 'pt' ? 'Nova rota' : 'New route')
    press(say.choose)
    fireEvent.click(
      screen
        .getAllByRole('button', { name: new RegExp(`^${name}`) })
        .find((one) => one.closest('.ar-route'))!
    )
    expect(asked()).toBe(say.say(name))
  })

  it('is the only one the answer may change, whatever the AI sends', async () => {
    open(language, id)
    fillOthers(id)
    const before = others(id)
    const other = id === 'tree-3' ? 'Breach' : 'Delirium'
    const english = NAMES.en[IDS.indexOf(id as (typeof IDS)[number])]!
    for (const words of [say.say(name), say.better(name)]) {
      for (const wish of [
        { trees: ['main'] },
        { trees: [english, 'main'] },
        { trees: [other] },
        { trees: [english], drop: [other] },
        { trees: [english], limits: 'main 5' },
        { drop: [english] },
        { name: 'x' },
        { back: true }
      ]) {
        const refused = await answer(words, wish)
        expect(refused).toMatchObject({ ok: false, used: false })
        expect(refused.data).toContain(name)
      }
      expect(stepsOf(id)).toBe(0)
      expect(others(id)).toEqual(before)
    }
    // The person went to another tree while it was made.
    open(language, id === 'tree-2' ? 'tree-4' : 'tree-2')
    expect(await answer(say.say(name), { trees: [english] })).toMatchObject({
      ok: true,
      used: true
    })
    expect(stepsOf(id)).toBeGreaterThan(5)
    expect(others(id)).toEqual(before)
    goBack()
    expect(stepsOf(id)).toBe(0)
    expect(others(id)).toEqual(before)
  })

  it('is the only one the app changes without the AI, and the undo takes back only that', () => {
    account.blocked = 'waitSignIn'
    open(language, id)
    fillOthers(id)
    const before = others(id)
    render(<AtlasTab />)
    press(say.make(name))
    expect(asked()).toBe('')
    expect(stepsOf(id)).toBeGreaterThan(5)
    expect(others(id)).toEqual(before)
    openMore()
    press(language === 'pt' ? 'Desfazer' : 'Undo')
    expect(stepsOf(id)).toBe(0)
    expect(others(id)).toEqual(before)
  })

  it('says whose request it is, seen from another tree, and makes that one when nobody answers', () => {
    open(language, id)
    render(<AtlasTab />)
    press(say.make(name))
    const elsewhere = id === 'tree-2' ? 'tree-4' : 'tree-2'
    act(() => useAtlasPlace.setState({ tree: elsewhere }))
    const told = (): string =>
      screen
        .getAllByRole('status')
        .map((one) => one.textContent)
        .join()
    expect(told()).toContain(say.asked(name))
    chat.shown = { status: 'answering', question: say.say(name), problem: null }
    act(() => useBring.setState({ asking: null, askedAlone: false }))
    expect(told()).toContain(say.asked(name))
    chat.shown = { status: 'idle', question: say.say(name), problem: 'failed' as never }
    act(() => useAtlasPlace.setState({ tree: null }))
    press(say.alone(name))
    expect(stepsOf(id)).toBeGreaterThan(5)
    expect(stepsOf(elsewhere)).toBe(0)
    expect(useAtlasPlace.getState().tree).toBe(id)
  })

  it('is named by its card and by the line of the result, also after a route for another tree', async () => {
    open(language, id)
    const offered = routeIn((await answer(say.say(name), { trees: [id] }, false)).head)!
    const { container, rerender } = render(<RouteOffer id={offered} />)
    expect(container.textContent).toContain(say.only(name))
    expect(screen.getByRole('region').getAttribute('aria-label')).toContain(name)
    act(() => putInUse(offered))
    rerender(<RouteOffer id={offered} isDone />)
    expect(container.textContent).toContain(say.done(name))
    act(() => makeByApp(id === 'tree-2' ? 'tree-4' : 'tree-2'))
    expect(container.textContent).toContain(say.done(name))
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('is read back from the message in either language, and from no other', () => {
    open(language, id)
    expect(treeAsked(say.say(name), both)).toBe(id)
    expect(treeAsked(`${say.better(name)}\n`, both)).toBe(id)
    expect(treeAsked(`${say.say(name)} E a principal também.`, both)).toBeNull()
    expect(asksWithoutMechanic(say.say(name), both)).toBe(false)
  })
})

it.each(['pt', 'en'] as const)(
  'speaks of the whole Atlas in the main tree, in %s',
  async (language) => {
    open(language, null)
    render(<AtlasTab />)
    openMore()
    press(WORDS[language].wholeButton)
    expect(asked()).toBe(WORDS[language].whole)
    expect(treeAsked(asked(), both)).toBeNull()
    // The AI may then change the trees it thinks best.
    expect(await answer(asked(), { trees: ['main', 'Breach'] })).toMatchObject({ used: true })
    const { routes, route } = currentAtlas()
    expect(routes?.find((one) => one.id === route)?.changed).toEqual(['main', 'tree-2'])
  }
)

it('offers no way back in a tree when it would change another one', () => {
  open('pt', 'tree-4')
  makeByApp('tree-4')
  makeByApp('tree-3')
  render(<AtlasTab />)
  openMore()
  expect(screen.queryByRole('button', { name: /Desfazer|Voltar para a anterior/ })).toBeNull()
  act(() => useAtlasPlace.setState({ tree: 'tree-3' }))
  openMore()
  press('Desfazer')
  expect(stepsOf('tree-3')).toBe(0)
  expect(stepsOf('tree-4')).toBeGreaterThan(5)
})

it.each([
  ['pt', 'Rota de Templo'],
  ['en', 'Temple route']
] as const)(
  'opens a route kept when the app said Incursion, with the name of now, in %s',
  (language, now) => {
    open(language, 'tree-7')
    makeByApp('tree-7')
    const plan = treeProgress('tree-7').plan!
    for (const old of ['Rota de Incursão', 'Incursion route']) {
      const name = { text: old, safe: true as const }
      putInUse(
        offerRoute({ name, plans: { 'tree-7': { ...plan, name } }, changed: ['tree-7'] }, 'app')
      )
      const { container, unmount } = render(<AtlasTab />)
      openMore()
      expect(container.textContent).toContain(now)
      expect(container.textContent).not.toMatch(/Incurs/)
      expect(stepsOf('tree-7')).toBe(planSteps(plan).length)
      unmount()
    }
  }
)
