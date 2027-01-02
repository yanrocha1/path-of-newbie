import { expect, it } from 'vitest'
import { OVER_SIZE, placeBesideCursor, placeInCorner } from './over-place'
import { firstPanel, PANEL_CORNERS, panelIn, panelSize, placeApart, pulled } from './panel-place'

type Rect = { x: number; y: number; width: number; height: number }

const screen = (width: number, height: number): Rect => ({ x: 0, y: 0, width, height })
const FULL = screen(1920, 1080)
const SCREENS = {
  '1080p': FULL,
  '1080p at 150%': screen(1280, 720),
  '1440p': screen(2560, 1440),
  '1440p at 125%': screen(2048, 1152),
  '1440 wide': screen(1440, 900),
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
  'opens with life, mana, map and effects in sight, and never meets the card: %s',
  (_name, game) => {
    for (const corner of PANEL_CORNERS) {
      const panel = firstPanel(game, corner)
      for (const [what, place] of Object.entries(ofGame(game))) {
        expect(isOver(panel, place), `${corner} over ${what}`).toBe(false)
      }
      for (const place of [placeBesideCursor, placeInCorner]) {
        for (let across = 0; across < 20; across += 1) {
          for (let down = 0; down < 12; down += 1) {
            const cursor = {
              x: Math.round(game.x + ((across + 0.5) * game.width) / 20),
              y: Math.round(game.y + ((down + 0.5) * game.height) / 12)
            }
            const card = placeApart(place, cursor, game, OVER_SIZE, panel)
            expect(card).not.toBeNull()
            expect(isOver(card!, panel)).toBe(false)
          }
        }
      }
    }
  }
)

it('is about 400 wide in a common screen, and never more than a third taller than it was', () => {
  expect(firstPanel(FULL)).toEqual({ x: 24, y: 64, width: 400, height: 560 })
  expect(panelSize({ width: 640, height: 5000 }, FULL)).toEqual({ width: 640, height: 828 })
  expect(panelSize({ width: 1, height: 1 }, FULL)).toEqual({ width: 280, height: 336 })
})

it('stays whole inside the game, wherever it was left', () => {
  const far = { x: 5000, y: -300, width: 400, height: 560 }
  expect(panelIn(FULL, far)).toEqual({ x: 1520, y: 0, width: 400, height: 560 })
  const second = SCREENS['a second monitor']
  expect(panelIn(second, { ...far, x: 100, y: 100 })).toMatchObject({ x: -2460, y: 300 })
})

it('grows from its corner only as far as the game goes', () => {
  const at = { x: 1500, y: 600, width: 400, height: 480 }
  const from = { at, mouse: { x: 1900, y: 1080 } }
  expect(pulled('size', from, { x: 2200, y: 1500 }, FULL)).toEqual({ ...at, width: 420 })
  expect(pulled('move', from, { x: 1800, y: 1000 }, FULL)).toEqual({ ...at, x: 1400, y: 520 })
})

it('says that a small screen has no room for both', () => {
  const small = screen(760, 600)
  const at = { x: 180, y: 300 }
  expect(placeApart(placeBesideCursor, at, small, OVER_SIZE, firstPanel(small))).toBeNull()
})
