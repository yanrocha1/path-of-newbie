import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { drawnScene } from './build-scene'
import { fit, pointAt, seenBy, within, zoomAt } from './tree-camera'
import { linesBetween, placePoints } from './tree-scene'

const file = path.resolve(import.meta.dirname, '../../../../../resources/poe2-trees/1_0.json')
const tree = JSON.parse(readFileSync(file, 'utf8')) as Poe2CompactTree
const WITCH_START = 54447
const VOID = 3492

describe('placePoints', () => {
  const points = placePoints(tree, new Set([WITCH_START, VOID]), 'Lich')

  it('keeps the whole tree and only the character ascendancy, in the middle', () => {
    expect(points.length).toBeGreaterThan(4400)
    const inner = points.filter(({ node }) => node.ascendancy)
    expect(new Set(inner.map(({ node }) => node.ascendancy))).toEqual(new Set(['Lich']))
    expect(Math.max(...inner.map(({ x, y }) => Math.hypot(x, y)))).toBeLessThan(1100)
    expect(
      points
        .filter(({ marked }) => marked)
        .map(({ node }) => node.id)
        .sort()
    ).toEqual([VOID, WITCH_START])
  })

  it('draws each line once and only between points on the screen', () => {
    const lines = linesBetween(new Map(points.map((point) => [point.node.id, point])))
    const keys = lines.map(({ from, to }) => [from.node.id, to.node.id].sort().join('-'))
    expect(new Set(keys).size).toBe(keys.length)
    expect(lines.length).toBeGreaterThan(4000)
  })
})

describe('camera', () => {
  const all = { minX: -1000, minY: -1000, maxX: 1000, maxY: 1000 }
  const size = { width: 600, height: 400 }

  it('keeps the place under the mouse while zooming', () => {
    const before = fit(all, size)
    const at = { x: 450, y: 120 }
    const after = zoomAt(before, 1.5, at, all, size)
    const place = (camera: typeof before) => camera.x + (at.x - 300) / camera.scale
    expect(place(after)).toBeCloseTo(place(before), 6)
  })

  it('never leaves the tree', () => {
    const far = within({ x: 99_999, y: 0, scale: 0.000_01 }, all, size)
    expect(far).toEqual({ x: 1000, y: 0, scale: fit(all, size).scale })
  })

  it('still sees the tree when coming closer in the corner it was dragged to', () => {
    vi.stubGlobal(
      'Path2D',
      class {
        arc(): void {}
        moveTo(): void {}
        lineTo(): void {}
        closePath(): void {}
      }
    )
    const { all: whole, points } = drawnScene({
      tree,
      character: { className: 'Witch', ascendancy: null },
      art: null,
      marked: new Set([WITCH_START]),
      wanted: new Set(),
      chosen: new Map(),
      isNext: () => false
    })
    vi.unstubAllGlobals()
    const corner = within({ x: whole.minX, y: whole.minY, scale: 0 }, whole, size)
    const near = zoomAt(corner, 1000, { x: 300, y: 200 }, whole, size)
    const seen = seenBy(near, size)
    const isSeen = ({ x, y }: { x: number; y: number }): boolean =>
      x > seen.minX && x < seen.maxX && y > seen.minY && y < seen.maxY
    expect(points.some(isSeen)).toBe(true)
  })

  it('finds the point under the mouse and nothing in the empty', () => {
    const [point] = placePoints(tree, new Set(), null)
    const camera = { x: point!.x, y: point!.y, scale: 0.2 }
    expect(pointAt([point!], camera, { x: 303, y: 200 }, size)).toBe(point)
    expect(pointAt([point!], camera, { x: 380, y: 200 }, size)).toBeNull()
  })
})
