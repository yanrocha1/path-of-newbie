// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { planSteps } from '../../../../../shared/poe2/atlas'
import { recommendedPlan } from '../../../../../shared/poe2/atlas-tools/ready-routes'
import { LIVE_OFF, type AtlasHeard } from '../../../../../shared/poe2/live'
import { useLive } from '../../live/live-store'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import type { Camera } from '../../tree/tree-camera'
import { useAtlasData } from '../atlas-data'
import { withGameLines } from '../atlas-from-game'
import { changeAtlas, treeProgress } from '../atlas-progress'
import { changeByGame, currentAtlas } from '../atlas-store'
import { AtlasTab } from '../AtlasTab'
import { useAtlasPlace } from '../atlas-place'
import { bothAtlases } from '../both-atlases.test-support'
import { pretendPointsFile } from '../pretend-points-file.test-support'
import type { MainScene } from './main-scene'

/** What the map last drew, and from where. */
const drawn = vi.hoisted(() => ({ scene: null as unknown, camera: null as unknown }))
vi.mock('./draw-main', () => ({
  drawMain: (_context: unknown, scene: unknown, camera: unknown) => {
    Object.assign(drawn, { scene, camera })
    return []
  },
  drawNextMain: () => []
}))
vi.mock('../RouteChoice', () => ({ RouteChoice: () => null }))
vi.mock('../../motion/motion', async (real) => ({ ...(await real()), isMotionOff: () => true }))

const FRAME = { width: 900, height: 600 }
const both = bothAtlases()
const main = both.pt.trees[0]!
const ROUTE = planSteps(recommendedPlan(both.en, 'pt')).map(({ point }) => point)
const paid = (id: number): boolean => !['start', 'free'].includes(main.nodes[String(id)]!.point)
/** With its eight options. */
const ESSENCES = 63810
/** Asks for something that tells of the story. */
const GRASS = 717

const camera = (): Camera => ({ ...(drawn.camera as Camera) })
const scene = (): MainScene => drawn.scene as MainScene
const frames = (): Promise<void> =>
  act(async () => {
    for (let n = 0; n < 4; n += 1) {
      await new Promise((done) => requestAnimationFrame(done))
    }
  })
const canvas = (): HTMLCanvasElement => document.querySelector<HTMLCanvasElement>('.mr-map canvas')!
/** Over the map: the next one. */
const heading = (): string => document.querySelector('h1')!.textContent!
const place = (): string => document.querySelector('.po-title p')!.textContent!
/** In the column: the next one, or another that is open. */
const inColumn = (): string => document.querySelector('.point-card h2')!.textContent!
const isOnNext = (): boolean => document.querySelector('.point-card[data-next]') !== null
const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name })
const pressRare = (name: string): void => {
  fireEvent.click(button('Mais'))
  fireEvent.click(button(name))
}
/** Where a point is in the frame. */
function at(id: number): { x: number; y: number } {
  const { x, y, scale } = camera()
  const point = scene().byId.get(id)!
  return { x: (point.x - x) * scale + 450, y: (point.y - y) * scale + 300 }
}
function pointer(type: string, { x, y }: { x: number; y: number }): void {
  const event = new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0 })
  Object.defineProperties(event, { offsetX: { value: x }, offsetY: { value: y } })
  act(() => void canvas().dispatchEvent(event))
}
async function drag(from: { x: number; y: number }, dx: number, dy: number): Promise<void> {
  pointer('pointerdown', from)
  pointer('pointermove', { x: from.x + dx / 2, y: from.y + dy / 2 })
  pointer('pointermove', { x: from.x + dx, y: from.y + dy })
  pointer('pointerup', { x: from.x + dx, y: from.y + dy })
  await frames()
}
async function press(where: { x: number; y: number }): Promise<void> {
  pointer('pointerdown', where)
  pointer('pointerup', where)
  await frames()
}
/** As the app does with each line of the game's log. */
async function gameTakes(...points: readonly number[]): Promise<void> {
  await act(async () => {
    const now = currentAtlas()
    const lines = points.map((point, index): AtlasHeard => ({
      who: 'ana',
      tree: 'main',
      point,
      taken: true,
      at: `2026/12/01 10:00:${String(index).padStart(2, '0')}`
    }))
    changeByGame(
      { ...now.trees, main: withGameLines(main, treeProgress('main'), lines) },
      undefined
    )
  })
  await frames()
}

const nothing = (): void => {}
/** The names are written for real, on nothing. */
const CANVAS = {
  get canvas() {
    return document.body
  },
  measureText: (words: string) => ({ width: words.length * 7 }),
  setTransform: nothing,
  clearRect: nothing,
  drawImage: nothing,
  save: nothing,
  restore: nothing,
  beginPath: nothing,
  moveTo: nothing,
  lineTo: nothing,
  stroke: nothing,
  fillText: nothing
}

beforeEach(async () => {
  pretendPointsFile()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  )
  const proto = HTMLCanvasElement.prototype
  vi.spyOn(proto, 'getContext').mockReturnValue(CANVAS as never)
  vi.spyOn(proto, 'clientWidth', 'get').mockReturnValue(FRAME.width)
  vi.spyOn(proto, 'clientHeight', 'get').mockReturnValue(FRAME.height)
  proto.setPointerCapture = () => {}
  useLive.setState({ state: null })
  useAtlasData.setState({ atlas: both.pt, both, pointsRead: true })
  useAtlasPlace.setState({ tree: null })
  usePoe2Preferences.setState({ language: 'pt', gameLanguage: 'pt', spoilers: true })
  render(<AtlasTab />)
  await frames()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('drags the map by as much as the hand, and a drag that starts on a point presses nothing', async () => {
  const before = camera()
  const name = inColumn()
  await drag(at(ESSENCES), 120, -45)
  expect(camera().scale).toBe(before.scale)
  expect((before.x - camera().x) * before.scale).toBeCloseTo(120, 6)
  expect((before.y - camera().y) * before.scale).toBeCloseTo(-45, 6)
  expect(inColumn()).toBe(name)

  await press(at(ESSENCES))
  expect(inColumn()).toBe('Radiestesia de Essência')
})

it('comes closer to what is under the cursor', async () => {
  const cursor = { x: 640, y: 210 }
  const under = (): number[] => {
    const { x, y, scale } = camera()
    return [x + (cursor.x - 450) / scale, y + (cursor.y - 300) / scale]
  }
  const [before, scale] = [under(), camera().scale]
  const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -100 })
  Object.defineProperties(event, {
    clientX: { value: cursor.x },
    clientY: { value: cursor.y },
    ctrlKey: { value: false },
    shiftKey: { value: false }
  })
  act(() => void canvas().dispatchEvent(event))
  await frames()
  expect(event.defaultPrevented).toBe(true)
  expect(camera().scale / scale).toBeCloseTo(1.246, 2)
  expect(under()[0]).toBeCloseTo(before[0]!, 3)
  expect(under()[1]).toBeCloseTo(before[1]!, 3)
})

it('stays where the person left it when the game marks a point, until asked to go to the next', async () => {
  await drag({ x: 300, y: 300 }, 60, 200)
  const left = camera()
  await gameTakes(...ROUTE.slice(0, 6))
  expect(treeProgress('main').placed).toHaveLength(6)
  expect(camera()).toEqual(left)

  fireEvent.click(button('Árvore inteira'))
  await frames()
  const whole = camera()
  expect(whole.scale).toBeLessThan(left.scale / 2)
  await gameTakes(ROUTE[6]!)
  expect(camera()).toEqual(whole)

  pressRare('Ir ao próximo')
  await frames()
  const next = scene().points.find(({ planned }) => planned === 'next')!
  expect(next.node.id).toBe(ROUTE.find((id) => !treeProgress('main').placed.includes(id)))
  const { x, y } = at(next.node.id)
  expect(x).toBeGreaterThan(60)
  expect(x).toBeLessThan(840)
  expect(y).toBeGreaterThan(200)
  expect(y).toBeLessThan(460)
})

it('goes on from who took seven points in another order', async () => {
  const taken = [6, 4, 2, 7, 5, 3, 1].map((index) => ROUTE[index]!)
  expect(taken.filter(paid)).toHaveLength(7)
  await gameTakes(...taken)
  expect(place()).toBe('Próximo ponto, 8 de 75')
  const next = scene().points.find(({ planned }) => planned === 'next')!
  expect(next.node.id).toBe(ROUTE[0])
  expect(next.order).toBe(8)
  expect(scene().points.filter(({ marked, order }) => marked && order !== undefined)).toEqual([])
})

it('leads through the whole route, one press at a time, to the whole tree', async () => {
  const said: string[] = []
  // The five the game gives have no number.
  for (let step = 0; step < 80; step += 1) {
    said.push(place())
    fireEvent.click(button('Já coloquei'))
    await frames()
  }
  expect(said.filter((words) => words.endsWith('de 75'))).toEqual(
    Array.from({ length: 75 }, (_, index) => `Próximo ponto, ${index + 1} de 75`)
  )
  expect(new Set(treeProgress('main').placed)).toEqual(new Set(ROUTE))
  expect(heading()).toBe('Árvore completa')
})

it('asks aside for the option the game did not say, and the next step does not wait', async () => {
  useLive.setState({ state: { ...LIVE_OFF, on: true } })
  const upTo = ROUTE.indexOf(ESSENCES) + 1
  await gameTakes(...ROUTE.slice(0, upTo))
  expect(scene().byId.get(ROUTE[upTo]!)?.planned).toBe('next')

  screen.getByText('Em Radiestesia de Essência, você pegou a 8, a recomendada?')
  fireEvent.click(button('Sim, essa'))
  await frames()
  expect(treeProgress('main').options[ESSENCES]).toBe(main.nodes[String(ESSENCES)]!.options[7]!.id)
  expect(scene().byId.get(ESSENCES)?.choice).toBe(8)
})

it('lists the recommended option first, and the others as the game numbers them', async () => {
  await act(async () => changeAtlas('main', { placed: ROUTE.slice(0, ROUTE.indexOf(ESSENCES)) }))
  await frames()
  fireEvent.click(button('Ver as outras'))
  const numbers = [...document.querySelectorAll('.main-options b')].map((one) => one.textContent)
  expect(numbers).toEqual(['8', '1', '2', '3', '4', '5', '6', '7'])
})

it('says the second suggestion once, apart from the reason', async () => {
  await act(async () => changeAtlas('main', { placed: ROUTE.slice(0, ROUTE.indexOf(5401)) }))
  await frames()
  pressRare('Ir ao próximo')
  const [first, second] = [...document.querySelectorAll('.main-options li')]
  expect(first!.getAttribute('aria-current')).toBe('true')
  expect(first!.textContent).toMatch(/Mais gemas para você usar\.$/)
  expect(second!.textContent).toMatch(
    /Se você já limpa mapas sem morrer\. Os suportes de linhagem são para vender\.$/
  )
})

const open = async (id: number): Promise<void> => {
  fireEvent.click(button('Árvore inteira'))
  await frames()
  await press(at(id))
}
const placeFirst = (count: number): Promise<void> =>
  act(async () => changeAtlas('main', { placed: ROUTE.slice(0, count) }))
const escape = async (): Promise<void> => {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
  await frames()
}

it('goes on to the next point once the open one is marked, by the person or by the game', async () => {
  const next = scene().points.find(({ planned }) => planned === 'next')!.node.id
  await open(next)
  fireEvent.click(button('Já coloquei'))
  await frames()
  expect(treeProgress('main').placed).toContain(next)
  expect(screen.queryByRole('button', { name: 'Remover este ponto' })).toBeNull()
  expect(isOnNext()).toBe(true)

  const after = ROUTE.filter((id) => !treeProgress('main').placed.includes(id))
  await open(after[1]!)
  expect(isOnNext()).toBe(false)
  await gameTakes(after[1]!)
  expect(isOnNext()).toBe(true)

  // One that was placed before stays open: this is how it is taken out.
  await open(next)
  button('Remover este ponto')
})

it('says the tree is complete only when it is', async () => {
  const short = { ...recommendedPlan(both.en, 'pt')!, name: { text: 'Curta', safe: true as const } }
  const parts = [{ ...short.parts[0]!, steps: planSteps(short).slice(0, 22) }]
  const points = parts[0]!.steps.map(({ point }) => point)
  await act(async () =>
    changeAtlas('main', { plan: { ...short, origin: 'imported', parts }, placed: points })
  )
  expect(heading()).toBe('Rota concluída')
  screen.getByText(
    `Os ${points.filter(paid).length} pontos da rota estão no lugar. A árvore ainda tem outros.`
  )
  fireEvent.click(button('Usar a ordem recomendada'))
  await frames()
  // What was placed counts, though this route starts after it.
  expect(place()).toBe(`Próximo ponto, ${points.filter(paid).length + 1} de 75`)
  await placeFirst(ROUTE.length)
  expect(heading()).toBe('Árvore completa')
})

/** An extra tablet, for weaker ones. */
const TABLET = 45829
it('says all an option does, and that something of it is hidden', async () => {
  await act(async () => usePoe2Preferences.setState({ spoilers: false }))
  await open(TABLET)
  const [first, second, third] = [...document.querySelectorAll('.main-options li')]
  expect(first!.textContent).toContain('Uma tábua adicional pode ser usada')
  expect(first!.textContent).toContain(
    'Efeito dos modificadores explícitos das tábuas reduzido em 25%'
  )
  for (const one of [second!, third!]) {
    expect(one.textContent).toContain('Tem algo da história aqui, então fica escondido.')
    expect(one.textContent).not.toMatch(/cidadela/)
  }
})

it('closes one thing at a time with Esc, and never leaves the focus on the page', async () => {
  await open(ESSENCES)
  const others = button('Ver as outras')
  others.focus()
  fireEvent.click(others)
  await escape()
  expect(document.querySelectorAll('.main-options li')).toHaveLength(1)
  expect(inColumn()).toBe('Radiestesia de Essência')
  button('Voltar ao próximo').focus()
  await escape()
  expect(isOnNext()).toBe(true)
  expect(document.activeElement).toBe(document.querySelector('.point-card'))

  await placeFirst(ROUTE.indexOf(ESSENCES))
  fireEvent.click(button('Ver as outras'))
  const option = document.querySelector<HTMLElement>('.main-options li:last-child button')!
  option.focus()
  fireEvent.click(option)
  // The one taken stays, and the others go.
  expect(document.activeElement).toBe(option)
  expect(option.getAttribute('aria-pressed')).toBe('true')

  pressRare('Mudar rota')
  await frames()
  expect(document.activeElement?.tagName).toBe('INPUT')
  await escape()
  expect(document.querySelector('.atlas-draft')).toBeNull()
  expect(document.activeElement).toBe(document.querySelector('.point-card'))
})

it('lists the next point under another that is open', async () => {
  const next = heading()
  await open(ESSENCES)
  expect(document.querySelector('.mr-then b')!.textContent).toBe(next)
})

it.each([
  [
    'pt',
    'en',
    'Antes precisa de: Applies to Level 75+ Areas. O resto conta algo da história e está escondido.'
  ],
  [
    'en',
    'pt',
    'First you need: Aplica-se a áreas de nível 75+. The rest tells of the story, and is hidden.'
  ]
] as const)(
  'with the app in %s, says in %s only what the game wrote',
  async (language, game, said) => {
    await open(GRASS)
    await act(async () => {
      usePoe2Preferences.setState({ language, gameLanguage: game, spoilers: false })
      useAtlasData.setState({ atlas: both[game] })
    })
    expect(document.querySelector('.point-card')!.textContent).toContain(said)
  }
)
