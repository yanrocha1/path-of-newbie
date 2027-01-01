import { expect, it } from 'vitest'
import { DEFAULT_PANEL } from './panel'
import {
  asideOf,
  DEFAULT_WHOLE,
  formOf,
  placeColumn,
  placeWhole,
  readChoice,
  readWholeSettings
} from './whole'
import { DEFAULT_MINI } from './windows-state'

type Rect = { x: number; y: number; width: number; height: number }
const isOver = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** Measured at a height of 1080, and growing with it. */
function ofGame({ x, y, width, height }: Rect): Record<string, Rect> {
  const unit = height / 1080
  const orb = 228 * unit
  return {
    life: { x, y: y + height - orb, width: orb, height: orb },
    mana: { x: x + width - orb, y: y + height - orb, width: orb, height: orb },
    effects: { x, y, width: 420 * unit, height: 60 * unit }
  }
}

it('begins as it always was, with keys that are neither of the panel nor of the small window', () => {
  expect(readWholeSettings(undefined)).toEqual({ opens: 'card', shortcut: 'F9', aside: 0 })
  expect(readWholeSettings({ opens: 'everything', shortcut: 'A' })).toEqual(DEFAULT_WHOLE)
  expect(readWholeSettings({ opens: 'column', shortcut: 'F7', aside: -0.2 })).toEqual({
    opens: 'column',
    shortcut: 'F7',
    aside: -0.2
  })
  expect(readWholeSettings({ aside: 'left' }).aside).toBe(0)
  expect([DEFAULT_PANEL.shortcut, DEFAULT_MINI.shortcut]).not.toContain(DEFAULT_WHOLE.shortcut)
})

it.each([
  ['1920', { x: 0, y: 0, width: 1920, height: 1080 }],
  ['2560', { x: 0, y: 0, width: 2560, height: 1440 }],
  ['1440', { x: 0, y: 0, width: 1440, height: 900 }],
  ['a second monitor', { x: -2560, y: 200, width: 2560, height: 1440 }]
])('leaves life, mana, effects and the copied item in sight: %s', (_name, game) => {
  for (const side of [0.2, 0.85]) {
    const cursor = { x: game.x + game.width * side, y: game.y + game.height * 0.6 }
    const at = placeWhole(cursor, game)
    for (const [what, place] of Object.entries(ofGame(game))) {
      expect(isOver(at, place), `${side} over ${what}`).toBe(false)
    }
    expect(isOver(at, { ...cursor, width: 1, height: 1 })).toBe(false)
  }
})

it('is whole inside a small game', () => {
  const game = { x: 0, y: 0, width: 1093, height: 614 }
  const at = placeWhole({ x: 900, y: 400 }, game)
  expect(at.x).toBeGreaterThanOrEqual(0)
  expect(at.y).toBeGreaterThanOrEqual(0)
  expect(at.x + at.width).toBeLessThanOrEqual(1093)
  expect(at.y + at.height).toBeLessThanOrEqual(614)
})

it('leaves the bag of the game in sight at 1920', () => {
  const at = placeWhole({ x: 1600, y: 700 }, { x: 0, y: 0, width: 1920, height: 1080 })
  expect(at.x + at.width).toBeLessThan(1300)
})

it('takes from the window only a choice of lines with numbers', () => {
  expect(readChoice([{ key: 'life', min: 80, max: 90, seller: 'x' }])).toEqual([
    { key: 'life', min: 80, max: 90 }
  ])
  expect(readChoice([{ key: 'cannot be frozen', min: null }])).toHaveLength(1)
  for (const wrong of [null, [], [{ key: 1, min: 2 }], [{ key: 'a', min: '2' }], [{ min: 2 }]]) {
    expect(readChoice(wrong)).toBeNull()
  }
})

it('opens with the keys what a copy opens, and the column for who has the card', () => {
  expect([formOf('card'), formOf('column'), formOf('whole')]).toEqual(['column', 'column', 'whole'])
})

it.each([
  ['1920', 1920, 1080, 666, 380, 440],
  ['2560', 2560, 1440, 888, 380, 440],
  // The two panels leave less than the least there.
  ['1440', 1440, 900, 555, 320, 330],
  ['ultrawide', 3440, 1440, 888, 380, 440],
  ['1920 at 150%', 1280, 720, 444, 380, 440]
])(
  'puts the column against the bag and clear of the stash: %s',
  (_name, width, height, panel, least, most) => {
    const at = placeColumn({ x: 100, y: 50, width, height })
    expect(at).toMatchObject({ y: 50, height })
    expect(at.width).toBeGreaterThanOrEqual(least)
    expect(at.width).toBeLessThanOrEqual(most)
    const bag = 100 + width - panel
    expect(bag - (at.x + at.width)).toBeGreaterThanOrEqual(0)
    expect(bag - (at.x + at.width)).toBeLessThanOrEqual(1)
    expect(at.x).toBeGreaterThanOrEqual(100 + panel)
  }
)

it('keeps the column where it was pushed, in a game of another size, and always on the screen', () => {
  const game = { x: 0, y: 0, width: 1920, height: 1080 }
  const aside = asideOf(500, game)
  expect(placeColumn(game, aside).x).toBe(500)
  const small = { x: 0, y: 0, width: 1280, height: 720 }
  const at = placeColumn(small, aside)
  expect(at.x).toBeLessThan(placeColumn(small).x)
  for (const far of [-9, 9]) {
    const pushed = placeColumn(small, far)
    expect(pushed.x).toBeGreaterThanOrEqual(0)
    expect(pushed.x + pushed.width).toBeLessThanOrEqual(1280)
  }
})
