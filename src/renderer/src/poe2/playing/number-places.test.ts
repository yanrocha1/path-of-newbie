import { expect, it } from 'vitest'
import { placeNumbers } from './number-places'

const FRAME = { left: 0, top: 9, right: 400, bottom: 300 }
/** Five points of a tree, the first of them the next one. */
const POINTS = [
  { x: 0, y: 0, half: 19 },
  { x: -900, y: 500, half: 14 },
  { x: 1500, y: -1200, half: 14 },
  { x: -700, y: 420, half: 14 },
  { x: 1650, y: -1350, half: 14 }
]

it.each([0.02, 0.04, 0.08, 0.16, 0.3])('covers no number with another at %s', (scale) => {
  const wanted = POINTS.map(({ x, y, half }) => ({ x: 200 + x * scale, y: 150 + y * scale, half }))
  const key = { left: 0, top: 260, right: 200, bottom: 300 }
  const places = placeNumbers(wanted, FRAME, [key])
  expect(places[0]).toEqual({ x: 200, y: 150 })
  places.forEach((one, at) =>
    places.slice(0, at).forEach((other, before) => {
      const apart = Math.hypot(one.x - other.x, one.y - other.y)
      expect(apart).toBeGreaterThan(wanted[at]!.half + wanted[before]!.half)
    })
  )
})
