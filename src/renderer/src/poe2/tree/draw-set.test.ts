import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { halfDrawn } from './draw-points'
import { drawSet } from './draw-set'
import type { TreePoint } from './tree-scene'

// Each colour of the theme is read here as its own name.
beforeAll(() => {
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name: string) => name }))
})
afterAll(() => vi.unstubAllGlobals())

/** What was written and the colours of the lines, by a pen that draws nowhere. */
function drawn(set: 1 | 2, scale: number): { words: string[]; colors: string[] } {
  const words: string[] = []
  const colors: string[] = []
  const pen = {
    strokeStyle: '',
    setLineDash: () => {},
    beginPath: () => {},
    arc: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    fill: () => {},
    stroke: () => colors.push(pen.strokeStyle),
    fillText: (text: string) => words.push(text)
  }
  const point = {
    node: { kind: 'small' },
    x: 0,
    y: 0,
    size: 1,
    marked: false,
    planned: 'next',
    set
  }
  drawSet(
    pen as unknown as CanvasRenderingContext2D,
    point as unknown as TreePoint,
    halfDrawn(point as unknown as TreePoint, scale, 1)
  )
  return { words, colors }
}

it.each([0.02, 0.05, 0.1, 0.25, 0.7])('says the set of the next point at %s', (scale) => {
  for (const [set, color] of [
    [1, '--poe2-set-1'],
    [2, '--poe2-set-2']
  ] as const) {
    const { words, colors } = drawn(set, scale)
    expect(words).toEqual([String(set)])
    // The set, and still the next one.
    expect(colors).toEqual(expect.arrayContaining([color, '--poe2-accent']))
  }
})
