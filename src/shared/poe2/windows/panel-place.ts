import { OVER_MARGIN, type placeBesideCursor, type placeInCorner } from './over-place'
import type { PanelCorner } from './panel'

type Point = { readonly x: number; readonly y: number }
type Size = { readonly width: number; readonly height: number }
type Rect = Point & Size

export const PANEL_WIDTH = 400
/** As it is drawn: with no item in the list, and what each one adds. */
export const PANEL_HEIGHT = 486
export const PANEL_ROW = 45
export const MOST_ROWS = 3
/** It gets this much smaller, and no more, to show one item of the list. */
const LEAST_WITH_A_ROW = 0.9

/** What the game keeps for itself at a height of 1080; it grows with the height, also on a wide screen. */
export const GAME = { height: 1080, orbs: 236, map: 328, effects: 64, side: 24 }
/** Between the panel and the card. */
const APART = 12

export type PanelPlace = {
  /** Where the panel is seen. */
  readonly seen: Rect
  /** The same up to the corner of what the card may use, so that nothing moves when the card comes. */
  readonly part: Rect
  readonly inset: Point
  readonly scale: number
  readonly rows: number
}

/** A place in that corner that leaves the life, the mana, the map and the effects in sight. */
export function placePanel(corner: PanelCorner, game: Rect, area: Rect): PanelPlace {
  const unit = game.height / GAME.height
  const isLeft = corner.startsWith('left')
  const isTop = corner.endsWith('top')
  const top = game.y + (isLeft ? GAME.effects : GAME.map) * unit
  const bottom = game.y + game.height - GAME.orbs * unit
  const room = bottom - top
  const withOne = room / (PANEL_HEIGHT + PANEL_ROW)
  const scale = Math.min(
    1,
    withOne >= LEAST_WITH_A_ROW ? withOne : room / PANEL_HEIGHT,
    (game.width - 2 * GAME.side * unit) / PANEL_WIDTH
  )
  const rows = Math.max(
    0,
    Math.min(MOST_ROWS, Math.floor((room / scale - PANEL_HEIGHT) / PANEL_ROW + 1e-6))
  )
  const width = Math.ceil(PANEL_WIDTH * scale)
  const height = Math.ceil((PANEL_HEIGHT + rows * PANEL_ROW) * scale)
  const side = GAME.side * unit
  const seen = {
    x: Math.round(isLeft ? game.x + side : game.x + game.width - side - width),
    y: Math.round(isTop ? top : bottom - height),
    width,
    height
  }
  const edges = {
    left: Math.min(seen.x, Math.round(area.x + OVER_MARGIN)),
    top: Math.min(seen.y, Math.round(area.y + OVER_MARGIN)),
    right: Math.max(seen.x + width, Math.floor(area.x + area.width - OVER_MARGIN)),
    bottom: Math.max(seen.y + height, Math.floor(area.y + area.height - OVER_MARGIN))
  }
  const x = isLeft ? edges.left : seen.x
  const y = isTop ? edges.top : seen.y
  const part = {
    x,
    y,
    width: (isLeft ? seen.x + width : edges.right) - x,
    height: (isTop ? seen.y + height : edges.bottom) - y
  }
  return {
    seen,
    part,
    inset: {
      x: isLeft ? seen.x - part.x : edges.right - seen.x - width,
      y: isTop ? seen.y - part.y : edges.bottom - seen.y - height
    },
    scale,
    rows
  }
}

const isOver = (one: Rect, other: Rect): boolean =>
  one.x < other.x + other.width &&
  other.x < one.x + one.width &&
  one.y < other.y + other.height &&
  other.y < one.y + one.height

/** Where the card goes with the panel there: as always when they do not meet, and else beside it. Null
 *  when the screen has no room for both. */
export function placeApart(
  place: typeof placeBesideCursor | typeof placeInCorner,
  cursor: Point,
  area: Rect,
  size: Size,
  panel: Rect | null
): Rect | null {
  const usual = place(cursor, area, size)
  if (!panel || !isOver(usual, panel)) {
    return usual
  }
  const isLeft = panel.x + panel.width / 2 < area.x + area.width / 2
  const left = isLeft ? panel.x + panel.width + APART - OVER_MARGIN : area.x
  const right = isLeft ? area.x + area.width : panel.x - APART + OVER_MARGIN
  return right - left < size.width + OVER_MARGIN * 2
    ? null
    : place(cursor, { ...area, x: left, width: right - left }, size)
}

export function aroundBoth(one: Rect | null, other: Rect | null): Rect | null {
  if (!one || !other) {
    return one ?? other
  }
  const x = Math.min(one.x, other.x)
  const y = Math.min(one.y, other.y)
  return {
    x,
    y,
    width: Math.max(one.x + one.width, other.x + other.width) - x,
    height: Math.max(one.y + one.height, other.y + other.height) - y
  }
}
