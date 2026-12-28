import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { drawNames } from './draw-names'
import type { TreePoint, TreeScene } from './tree-scene'

/** Every letter as wide as 8 pixels. */
const context = {
  measureText: (text: string) => ({ width: text.length * 8 }),
  fillRect: () => {},
  fillText: vi.fn()
}
beforeEach(() => {
  vi.stubGlobal('document', { fonts: { status: 'loading' } })
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '#000' }))
})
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

const SIZE = { width: 1000, height: 800 }

/** What is written with the map so close, from the first one to the last, and where. */
function written(points: readonly TreePoint[], scale: number) {
  const scene = {
    marked: points.filter(({ marked }) => marked),
    planned: points.filter(({ marked, planned }) => !marked && planned)
  } as unknown as TreeScene
  const boxes = drawNames(context as never, scene, [], { x: 0, y: 0, scale }, SIZE)
  return { names: context.fillText.mock.calls.splice(0).map(([name]) => String(name)), boxes }
}

it('names the next point first, then those of the way, and from far only what they have', () => {
  const close = [
    point('Taken', 0, 0, { marked: true }),
    point('On the way', 0, 300, { planned: 'later' }),
    point('Next one', 400, 0, { planned: 'next' })
  ]
  expect(written(close, 0.1).names).toEqual(['Next one', 'Taken'])
  expect(written(close, 0.6).names).toEqual(['Next one', 'On the way', 'Taken'])
})

it('writes no name over another, nor over a named point of the person or the next one', () => {
  const crowd = Array.from({ length: 25 }, (_, at) =>
    point(
      `Point ${at}`,
      (at % 5) * 260,
      Math.floor(at / 5) * 220,
      at === 12 ? { planned: 'next' } : { marked: true }
    )
  )
  for (const scale of [0.1, 0.2, 0.35]) {
    const { boxes } = written(crowd, scale)
    expect(boxes.length).toBeGreaterThan(1)
    boxes.forEach((box, at) => {
      for (const other of boxes.slice(at + 1)) {
        const apart = Math.abs(box.y - other.y) >= 19
        expect(apart || Math.abs(box.x - other.x) >= box.half + other.half).toBe(true)
      }
    })
    const next = { x: 520 * scale + SIZE.width / 2, y: 440 * scale + SIZE.height / 2 }
    for (const box of boxes.slice(1)) {
      const isOff = Math.abs(box.x - next.x) - box.half > 0 || Math.abs(box.y - next.y) > 9.5
      expect(isOff).toBe(true)
    }
  }
})
