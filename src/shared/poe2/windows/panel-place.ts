import { OVER_MARGIN, type placeBesideCursor, type placeInCorner } from './over-place'

/** The corners the panel of 0.16 had: kept only until the person moves the window. */
export const PANEL_CORNERS = ['left-top', 'left-bottom', 'right-top', 'right-bottom'] as const
export type PanelCorner = (typeof PANEL_CORNERS)[number]

type Point = { readonly x: number; readonly y: number }
type Size = { readonly width: number; readonly height: number }
export type Rect = Point & Size

/** Where the person left it, from the corner of the game, or the corner they had chosen. */
export type PanelKept = Rect | { readonly corner: PanelCorner }

/** As it is drawn; the window grows all of it with its width. */
export const PANEL_WIDTH = 400
const PANEL_HEIGHT = 560
export const PANEL_SIZE: Size = { width: PANEL_WIDTH, height: PANEL_HEIGHT }
/** As tall as the panel of 0.16 ever was, and the third more that the person may give this one. */
const TALLEST_BEFORE = 621
const MORE = 4 / 3
const LEAST_WIDTH = 280
/** Of its width: lower than this and the tree has no place over its words. */
const LEAST_SHAPE = 1.2
const WIDEST = 640
/** Smaller than this its letters cannot be read in a low window. */
const LEAST_SCALE = 0.9

/** What the game keeps for itself at a height of 1080; it grows with the height, also on a wide screen. */
export const GAME = { height: 1080, orbs: 236, map: 328, effects: 64, side: 24 }
/** Between the panel and the card. */
const APART = 12

const between = (least: number, value: number, most: number): number =>
  Math.round(Math.max(least, Math.min(most, value)))

/** Between what the game has over it and the life or the mana. */
const roomIn = ({ height }: Size, over = GAME.effects): number =>
  height * (1 - (over + GAME.orbs) / GAME.height)

/** The size the person asked for, as far as the window of the game lets it go. */
export function panelSize(asked: Size, game: Size): Size {
  const most = Math.min(TALLEST_BEFORE, roomIn(game)) * MORE
  const width = between(
    Math.min(LEAST_WIDTH, game.width),
    asked.width,
    Math.min(WIDEST, game.width, most / LEAST_SHAPE)
  )
  return { width, height: between(width * LEAST_SHAPE, asked.height, Math.min(most, game.height)) }
}

/** Where it opens for who never moved it: on the left, with the effects and the life in sight. */
export function firstPanel(game: Rect, corner: PanelCorner = 'left-top'): Rect {
  const isLeft = corner.startsWith('left')
  const unit = game.height / GAME.height
  const over = isLeft ? GAME.effects : GAME.map
  const room = roomIn(game, over)
  const scale = Math.max(LEAST_SCALE, Math.min(1, room / PANEL_HEIGHT))
  const size = panelSize(
    {
      width: Math.min(PANEL_WIDTH * scale, room / LEAST_SHAPE),
      height: Math.min(PANEL_HEIGHT * scale, room)
    },
    game
  )
  const side = GAME.side * unit
  const top = game.y + over * unit
  return {
    x: Math.round(isLeft ? game.x + side : game.x + game.width - side - size.width),
    y: Math.round(corner.endsWith('top') ? top : top + room - size.height),
    ...size
  }
}

/** Kept from the game's own corner, so that it is in the same place of the game wherever that is; all
 *  of it stays inside. */
export function panelIn(game: Rect, kept: PanelKept | null): Rect {
  if (!kept || 'corner' in kept) {
    return firstPanel(game, kept?.corner)
  }
  const size = panelSize(kept, game)
  return {
    x: game.x + between(0, kept.x, game.width - size.width),
    y: game.y + between(0, kept.y, game.height - size.height),
    ...size
  }
}
export const fromGame = (at: Rect, game: Point): Rect => ({
  ...at,
  x: at.x - game.x,
  y: at.y - game.y
})

/** The person holds it by its top or by its corner, and the mouse went from there to here. */
export function pulled(
  how: 'move' | 'size',
  from: { readonly at: Rect; readonly mouse: Point },
  mouse: Point,
  game: Rect
): Rect {
  const [x, y] = [mouse.x - from.mouse.x, mouse.y - from.mouse.y]
  const { at } = from
  if (how === 'move') {
    return panelIn(game, fromGame({ ...at, x: at.x + x, y: at.y + y }, game))
  }
  const room = {
    width: game.x + game.width - at.x,
    height: game.y + game.height - at.y
  }
  const size = panelSize({ width: at.width + x, height: at.height + y }, game)
  return {
    ...at,
    width: Math.min(size.width, room.width),
    height: Math.min(size.height, room.height)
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
