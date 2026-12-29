import { expect, it } from 'vitest'
import type { TreePoint } from '../tree-scene'
import { placeBeside } from './place-words'
import { toScreen, WordRoom, type WordBox, type WordView } from './word-room'

const REACH = 12
const NAME = { wide: 45, tall: 8 }

/** Rows of the person's points, some of them half out of sight. */
const points = Array.from({ length: 48 }, (_, at): TreePoint => ({
  node: { id: at, name: `Point ${at}`, kind: 'notable', edges: [], stats: [] } as never,
  x: (at % 8) * 78 - 300,
  y: Math.floor(at / 8) * 90 - 220,
  radius: REACH,
  size: 1,
  marked: true
}))
const view: WordView = {
  scene: { points, lines: [] },
  camera: { x: 0, y: 0, scale: 1 },
  size: { width: 600, height: 440 },
  over: {
    free: { left: 20, top: 20, right: 500, bottom: 420 },
    words: { left: 20, top: 20, right: 160, bottom: 90 }
  },
  reachOf: () => REACH
}

it('puts no name over a point, another name, the title or the edge', () => {
  const room = new WordRoom(view)
  const names: WordBox[] = []
  for (const point of points) {
    const at = { ...toScreen(view, point), reach: REACH }
    const place = placeBeside(room, at, NAME, 'nothing')
    if (place) {
      room.take(place.box)
      names.push(place.box)
    }
  }
  expect(names.length).toBeGreaterThan(12)
  names.forEach((one, index) => {
    expect(one.x - 45).toBeGreaterThanOrEqual(20)
    expect(one.x + 45).toBeLessThanOrEqual(500)
    expect(one.y - 8).toBeGreaterThanOrEqual(20)
    expect(one.y + 8).toBeLessThanOrEqual(420)
    expect(one.x - 45 < 160 && one.y - 8 < 90).toBe(false)
    for (const other of names.slice(index + 1)) {
      expect(Math.abs(one.x - other.x) < 90 && Math.abs(one.y - other.y) < 16).toBe(false)
    }
    for (const point of points) {
      const { x, y } = toScreen(view, point)
      const away = Math.hypot(
        Math.max(0, Math.abs(x - one.x) - 45),
        Math.max(0, Math.abs(y - one.y) - 8)
      )
      expect(away).toBeGreaterThanOrEqual(12)
    }
  })
})
