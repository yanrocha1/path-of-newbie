type Point = { readonly x: number; readonly y: number }
type Size = { readonly width: number; readonly height: number }
type Rect = Point & Size

/** The card is drawn at its top and may be shorter: the rest of the window is not seen. */
export const OVER_SIZE = { width: 400, height: 552 }

/** Room for the pointer, also a large one, so that the item stays in sight. */
const APART = 28
/** From the edge of the screen. */
export const OVER_MARGIN = 8
/** How far above the pointer the card begins. */
const ABOVE = 60

/** Further than this from where the item was copied, the person is looking at something else. A shaking
 *  hand, or another corner of a large item, stays well inside. */
const AWAY = 120

export const hasLeft = (from: Point, now: Point): boolean =>
  Math.hypot(now.x - from.x, now.y - from.y) > AWAY

const between = (value: number, least: number, most: number): number =>
  Math.round(Math.min(Math.max(value, least), Math.max(least, most)))

/** The part of the screen a card may use, and the card no larger than it. */
function within(
  area: Rect,
  size: Size
): { left: number; top: number; right: number; bottom: number } & Size {
  const width = Math.min(size.width, area.width - OVER_MARGIN * 2)
  const height = Math.min(size.height, area.height - OVER_MARGIN * 2)
  const left = area.x + OVER_MARGIN
  const top = area.y + OVER_MARGIN
  return {
    width,
    height,
    left,
    top,
    right: area.x + area.width - OVER_MARGIN - width,
    bottom: area.y + area.height - OVER_MARGIN - height
  }
}

const isIn = ({ x, y }: Point, area: Rect): boolean =>
  x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height

/** Where a card may be on the game's monitor. A game that fills it covers the taskbar too, and an item
 *  may be down there; beside a game in a window, the taskbar is left alone. */
export function areaOverGame(
  game: Rect | null,
  { bounds, workArea }: { readonly bounds: Rect; readonly workArea: Rect }
): Rect {
  // Another scale may leave a fraction of a pixel.
  const isFull =
    game !== null &&
    game.x <= bounds.x + 1 &&
    game.y <= bounds.y + 1 &&
    game.x + game.width >= bounds.x + bounds.width - 1 &&
    game.y + game.height >= bounds.y + bounds.height - 1
  return isFull ? bounds : workArea
}

/** The upper left corner, or the next one that is away from the pointer. */
export function placeInCorner(cursor: Point, area: Rect, size: Size): Rect {
  const { width, height, left, top, right, bottom } = within(area, size)
  const corners = [
    { x: Math.round(left), y: Math.round(top), width, height },
    { x: Math.round(right), y: Math.round(top), width, height },
    { x: Math.round(left), y: Math.floor(bottom), width, height },
    { x: Math.floor(right), y: Math.floor(bottom), width, height }
  ] as const
  const isTaken = (corner: Rect): boolean =>
    isIn(cursor, {
      x: corner.x - APART,
      y: corner.y - APART,
      width: width + APART * 2,
      height: height + APART * 2
    })
  return corners.find((corner) => !isTaken(corner)) ?? corners[0]
}

/** At the side of the pointer, never under it, and whole on the screen. Everything is in the units
 *  Windows' own scale gives, so it holds for every scale. */
export function placeBesideCursor(cursor: Point, area: Rect, size: Size): Rect {
  if (!isIn(cursor, area)) {
    return placeInCorner(cursor, area, size)
  }
  const { width, height, left, top, right, bottom } = within(area, size)
  const y = between(cursor.y - ABOVE, top, bottom)
  const after = Math.ceil(cursor.x + APART)
  const before = Math.floor(cursor.x - APART - width)
  if (after <= right) {
    return { x: after, y, width, height }
  }
  if (before >= left) {
    return { x: before, y, width, height }
  }
  // A narrow screen, such as one standing up: under it, or over it.
  const x = between(cursor.x - width / 2, left, right)
  const under = Math.ceil(cursor.y + APART)
  const over = Math.floor(cursor.y - APART - height)
  return under <= bottom || over < top
    ? { x, y: between(under, top, bottom), width, height }
    : { x, y: over, width, height }
}

/** The one line that is said once, under what the game writes at the top and away from where it is played. */
export const NEWS_SIZE: Size = { width: 400, height: 92 }
export const newsPlace = (area: Rect, size: Size): Rect => {
  const { width, height } = within(area, size)
  return {
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + area.height * 0.14),
    width,
    height
  }
}
