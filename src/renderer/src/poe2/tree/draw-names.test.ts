import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { drawNames } from './draw-names'
import type { TreePoint, TreeScene } from './tree-scene'

/** Every letter as wide as 8 pixels. */
const context = {
  measureText: (text: string) => ({ width: text.length * 8 }),
  strokeText: () => {},
  fillText: vi.fn()
}
beforeEach(() => vi.stubGlobal('document', { fonts: { status: 'loading' } }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const point = (name: string, x: number, y: number, more: Partial<TreePoint> = {}): TreePoint => ({
  node: { id: x * 1000 + y, name, kind: 'notable', x, y, edges: [], stats: [] } as never,
  x,
  y,
  radius: 78,
  size: 1,
  marked: false,
  ...more
})

/** What is written with the map so close, from the first one to the last. */
function written(points: readonly TreePoint[], scale: number): string[] {
  const scene = {
    marked: points.filter(({ marked }) => marked),
    planned: points.filter(({ marked, planned }) => !marked && planned)
  } as unknown as TreeScene
  const camera = { x: 0, y: 0, scale }
  drawNames(context as never, scene, [], camera, { width: 1000, height: 800 })
  return context.fillText.mock.calls.splice(0).map(([name]) => String(name))
}

it('names the next point first, then those of the way, and leaves out what does not fit', () => {
  const close = [
    point('Taken', 0, 0, { marked: true }),
    point('On the way', 200, 0, { planned: 'later' }),
    point('Next one', 400, 0, { planned: 'next' })
  ]
  expect(written(close, 0.1)).toEqual(['Next one'])
  expect(written(close, 0.2)).toEqual(['Next one', 'Taken'])
  expect(written(close, 0.6)).toEqual(['Next one', 'On the way', 'Taken'])
})

it('writes no name over another named point of the person or of the way', () => {
  const below = [
    point('Above', 0, 0, { marked: true }),
    point('Below', 0, 240, { marked: true }),
    point('Beside', 1200, 0, { planned: 'later' })
  ]
  expect(written(below, 0.1)).toEqual(['Beside', 'Below'])
  expect(written(below, 0.3)).toEqual(['Beside', 'Above', 'Below'])
})

it('keeps every other name off the ring of the next point, though that one is small and has none', () => {
  const small = point('Attribute', 0, 230, { planned: 'next', radius: 40 })
  const next = { ...small, node: { ...small.node, kind: 'small' } } as TreePoint
  const taken = point('Taken', 0, 0, { marked: true })
  expect(written([taken], 0.17)).toEqual(['Taken'])
  expect(written([taken, next], 0.17)).toEqual([])
  expect(written([taken, next], 0.6)).toEqual(['Taken'])
})
