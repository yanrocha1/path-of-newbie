import { expect, it } from 'vitest'
import { OVER_SIZE, placeBesideCursor, placeInCorner } from './over-place'
import { PANEL_CORNERS } from './panel'
import { aroundBoth, placeApart, placePanel } from './panel-place'

type Rect = { x: number; y: number; width: number; height: number }

const screen = (width: number, height: number): Rect => ({ x: 0, y: 0, width, height })
const SCREENS = {
  '1080p': screen(1920, 1080),
  '1080p at 150%': screen(1280, 720),
  '1440p': screen(2560, 1440),
  '1440p at 125%': screen(2048, 1152),
  wide: screen(3440, 1440),
  'a second monitor': { x: -2560, y: 200, width: 2560, height: 1440 }
}
const isOver = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** What the game draws, measured at 1080 and growing with the height. */
function ofGame({ x, y, width, height }: Rect): Record<string, Rect> {
  const unit = height / 1080
  const orb = 228 * unit
  return {
    life: { x, y: y + height - orb, width: orb, height: orb },
    mana: { x: x + width - orb, y: y + height - orb, width: orb, height: orb },
    map: { x: x + width - 360 * unit, y, width: 360 * unit, height: 312 * unit },
    effects: { x, y, width: 420 * unit, height: 60 * unit }
  }
}

it.each(Object.entries(SCREENS))(
  'leaves life, mana, map and effects in sight, and never meets the card: %s',
  (_name, game) => {
    for (const corner of PANEL_CORNERS) {
      const { seen, part, inset, rows, scale } = placePanel(corner, game, game)
      for (const [what, place] of Object.entries(ofGame(game))) {
        expect(isOver(seen, place), `${corner} over ${what}`).toBe(false)
      }
      expect(scale).toBeGreaterThan(0.7)
      expect(rows).toBeGreaterThanOrEqual(0)
      expect(part.width).toBe(seen.width + inset.x)
      expect(part.height).toBe(seen.height + inset.y)
      for (const place of [placeBesideCursor, placeInCorner]) {
        for (let across = 0; across < 20; across += 1) {
          for (let down = 0; down < 12; down += 1) {
            const cursor = {
              x: Math.round(game.x + ((across + 0.5) * game.width) / 20),
              y: Math.round(game.y + ((down + 0.5) * game.height) / 12)
            }
            const card = placeApart(place, cursor, game, OVER_SIZE, seen)
            expect(card).not.toBeNull()
            expect(isOver(card!, seen)).toBe(false)
            // The panel holds on to its corner of the window, so growing for the card never moves it.
            const box = aroundBoth(part, card)!
            expect(corner.startsWith('left') ? box.x : box.x + box.width).toBe(
              corner.startsWith('left') ? part.x : part.x + part.width
            )
            expect(corner.endsWith('top') ? box.y : box.y + box.height).toBe(
              corner.endsWith('top') ? part.y : part.y + part.height
            )
          }
        }
      }
    }
  }
)

it('shows the whole list in the first corner of a common screen', () => {
  expect(placePanel('left-top', SCREENS['1080p'], SCREENS['1080p'])).toMatchObject({
    rows: 3,
    scale: 1,
    seen: { x: 24, y: 64, width: 400 }
  })
})

it('gets a little smaller to show one item under the map of a common screen', () => {
  for (const corner of ['right-top', 'right-bottom'] as const) {
    const { rows, scale } = placePanel(corner, SCREENS['1080p'], SCREENS['1080p'])
    expect(rows).toBe(1)
    expect(scale).toBeGreaterThan(0.95)
  }
})

it('says that a small screen has no room for both', () => {
  const small = screen(760, 600)
  const { seen } = placePanel('left-top', small, small)
  expect(placeApart(placeBesideCursor, { x: 180, y: 300 }, small, OVER_SIZE, seen)).toBeNull()
})
