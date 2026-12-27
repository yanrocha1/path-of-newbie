import { expect, it } from 'vitest'
import { MovingCamera } from '../tree/moving-camera'
import { around, besideOf, boundsBeside, isMiddleCut, seenOf, type Part } from './uncovered'

const ALL = { minX: -11_000, minY: -11_000, maxX: 11_000, maxY: 11_000, round: true }
/** The map at 1093x614, at 1440x900 and at 1920x1080, with the longest notice each may have. */
const ROOMS: readonly [string, { width: number; height: number }, Part][] = [
  ['low', { width: 340, height: 363 }, { left: 46, top: 20, right: 300, bottom: 250 }],
  ['usual', { width: 610, height: 650 }, { left: 48, top: 25, right: 345, bottom: 330 }],
  ['large', { width: 880, height: 800 }, { left: 60, top: 32, right: 430, bottom: 420 }]
]

// The end of the tree is where the camera would be held back.
it.each(ROOMS)('never puts the next point under the notice: %s', (_name, size, notice) => {
  const free = besideOf({ left: 0, top: 0, right: size.width, bottom: size.height }, notice)
  for (const [x, y] of [
    [0, 0],
    [0, -10_900],
    [0, 10_900],
    [-10_900, 0],
    [10_900, 0]
  ] as const) {
    const camera = new MovingCamera()
    camera.frame(boundsBeside(ALL), size)
    camera.lookAt(
      around(
        [
          { x, y },
          { x: x + 900, y: y - 700 }
        ],
        size,
        free
      )!
    )
    const { now } = camera
    const spot = {
      x: (x - now!.x) * now!.scale + size.width / 2,
      y: (y - now!.y) * now!.scale + size.height / 2
    }
    const isUnder =
      spot.x > notice.left - 18 &&
      spot.x < notice.right + 18 &&
      spot.y > notice.top - 18 &&
      spot.y < notice.bottom + 18
    expect({ x, y, isUnder }).toEqual({ x, y, isUnder: false })
    expect(spot.x > 18 && spot.x < size.width - 18).toBe(true)
    expect(spot.y > 18 && spot.y < size.height - 18).toBe(true)
  }
})

// Next to the answer of a copied item the map is taller than what a low window shows of it.
it('keeps the next point inside a low window, also with nothing over the map', () => {
  const size = { width: 343, height: 540 }
  const seen = seenOf(size, 260)
  expect(isMiddleCut(size, seen)).toBe(true)
  const camera = around([{ x: 0, y: 0 }], size, seen)!
  expect((0 - camera.y) * camera.scale + size.height / 2).toBeCloseTo(130)
  expect(isMiddleCut({ width: 610, height: 650 }, seenOf({ width: 610, height: 650 }, 590))).toBe(
    false
  )
})
