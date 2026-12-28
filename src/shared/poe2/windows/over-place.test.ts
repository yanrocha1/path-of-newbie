import { expect, it } from 'vitest'
import { areaOverGame, OVER_SIZE, placeBesideCursor, placeInCorner } from './over-place'

const MONITORS = [
  [1920, 1080],
  [1440, 900],
  [2560, 1440],
  // Standing up.
  [1080, 1920]
] as const
const SCALES = [1, 1.25, 1.5]
/** A second monitor may be at the left of the first, or above it. */
const ORIGINS = [
  [0, 0],
  [-1920, -300]
] as const

it('is whole on the screen and never under the cursor, on every monitor and scale', () => {
  for (const [wide, high] of MONITORS) {
    for (const scale of SCALES) {
      for (const [x, y] of ORIGINS) {
        // As Windows gives it to the app, with 48 pixels of taskbar.
        const area = { x, y, width: wide / scale, height: (high - 48) / scale }
        for (let across = 0; across <= 20; across += 1) {
          for (let down = 0; down <= 20; down += 1) {
            const cursor = {
              x: Math.floor(x + ((area.width - 1) * across) / 20),
              y: Math.floor(y + ((area.height - 1) * down) / 20)
            }
            for (const place of [placeBesideCursor, placeInCorner]) {
              const card = place(cursor, area, OVER_SIZE)
              const where = `${place.name} ${wide}x${high} at ${scale}, ${cursor.x},${cursor.y}`
              expect(card.x >= area.x && card.y >= area.y, where).toBe(true)
              expect(card.x + card.width <= area.x + area.width, where).toBe(true)
              expect(card.y + card.height <= area.y + area.height, where).toBe(true)
              const isUnder =
                cursor.x > card.x - 16 &&
                cursor.x < card.x + card.width + 16 &&
                cursor.y > card.y - 16 &&
                cursor.y < card.y + card.height + 16
              expect(isUnder, where).toBe(false)
              expect(card).toMatchObject(OVER_SIZE)
            }
          }
        }
      }
    }
  }
})

it('stays near the item, at its right while there is room', () => {
  const area = { x: 0, y: 0, width: 1920, height: 1032 }
  expect(placeBesideCursor({ x: 500, y: 400 }, area, OVER_SIZE)).toEqual({
    x: 528,
    y: 340,
    ...OVER_SIZE
  })
  expect(placeBesideCursor({ x: 1700, y: 400 }, area, OVER_SIZE)).toEqual({
    x: 1272,
    y: 340,
    ...OVER_SIZE
  })
})

it('stays near an item at the foot of a game that covers the taskbar', () => {
  const monitor = {
    bounds: { x: 0, y: 0, width: 1920, height: 1080 },
    workArea: { x: 0, y: 0, width: 1920, height: 1032 }
  }
  const area = areaOverGame(monitor.bounds, monitor)
  expect(placeBesideCursor({ x: 1500, y: 1070 }, area, OVER_SIZE)).toEqual({
    x: 1072,
    y: 520,
    ...OVER_SIZE
  })
  // In a window the taskbar shows.
  expect(areaOverGame({ x: 0, y: 0, width: 1600, height: 900 }, monitor)).toBe(monitor.workArea)
  expect(areaOverGame(null, monitor)).toBe(monitor.workArea)
  const other = {
    bounds: { x: -1536, y: 0, width: 1536, height: 864 },
    workArea: { x: -1536, y: 0, width: 1536, height: 816 }
  }
  expect(areaOverGame({ x: -1536, y: 0, width: 1535.6, height: 863.4 }, other)).toBe(other.bounds)
})
