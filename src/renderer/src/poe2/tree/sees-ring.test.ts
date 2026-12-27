import { expect, it } from 'vitest'
import { seesRing } from './draw-tree'

const around = (x: number, y: number, half: number) => ({
  minX: x - half,
  maxX: x + half,
  minY: y - half,
  maxY: y + half
})

it('knows when the ring of the tree is in sight', () => {
  expect(seesRing(around(0, 0, 9000))).toBe(true)
  expect(seesRing(around(1500, 0, 200))).toBe(true)
  expect(seesRing(around(-1900, 0, 200))).toBe(true)
  // In its empty middle, beyond it, and at the corner of its square.
  expect(seesRing(around(0, 0, 600))).toBe(false)
  expect(seesRing(around(0, 5000, 2000))).toBe(false)
  expect(seesRing(around(1800, -1800, 300))).toBe(false)
})
