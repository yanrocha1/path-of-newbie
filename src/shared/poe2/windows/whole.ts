import type { CopiedItemCard } from '../copied-item'
import type { AdjustChoice, AdjustLine } from '../trade/adjust-lines'
import type { PanelUnsought } from './panel'
import { GAME } from './panel-place'
import { DEFAULT_WHOLE_SHORTCUT, readShortcut } from './shortcut'

export const COPY_OPENS = ['card', 'column', 'whole'] as const
/** What a copy in the game opens: the card, or the search with all the lines of the item, in a column
 *  beside the bag of the game or in a window of its own. */
export type CopyOpens = (typeof COPY_OPENS)[number]

/** The two that search and are pressed. */
export type SearchForm = Exclude<CopyOpens, 'card'>
/** What the shortcut opens: the one the person chose, and the smaller one of who has the card. */
export const formOf = (opens: CopyOpens): SearchForm => (opens === 'card' ? 'column' : opens)

export type WholeSettings = {
  readonly opens: CopyOpens
  /** Opens the search of the item copied last, whatever a copy opens. */
  readonly shortcut: string
  /** How far the person pushed the column from its first place, in heights of the game. */
  readonly aside: number
}
export const DEFAULT_WHOLE: WholeSettings = {
  opens: 'card',
  shortcut: DEFAULT_WHOLE_SHORTCUT,
  aside: 0
}

export function readWholeSettings(raw: unknown): WholeSettings {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const shortcut = typeof saved.shortcut === 'string' ? readShortcut(saved.shortcut) : null
  return {
    opens: COPY_OPENS.find((one) => one === saved.opens) ?? DEFAULT_WHOLE.opens,
    shortcut: shortcut?.ok ? shortcut.accelerator : DEFAULT_WHOLE.shortcut,
    aside: isNumber(saved.aside) ? saved.aside : DEFAULT_WHOLE.aside
  }
}

/** The search over the game, while it is open. */
export type WholeView = {
  readonly form: SearchForm
  /** Where it is drawn: the window itself covers the game, so that a press beside it closes it. */
  readonly at: Rect
  readonly shortcut: string
  /** Null while nothing was copied. */
  readonly card: CopiedItemCard | null
  /** `none`: the app knows no lines of it. */
  readonly lines: readonly AdjustLine[] | 'reading' | 'none'
  readonly unsought: PanelUnsought | null
}

const MOST_LINES = 60
const LONGEST_KEY = 600

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

/** Rebuilt field by field; whether it is of the item is said where the item is. */
export function readChoice(raw: unknown): readonly AdjustChoice[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MOST_LINES) {
    return null
  }
  const choice = raw.map((one: unknown): AdjustChoice | null => {
    const { key, min, max } = (one && typeof one === 'object' ? one : {}) as Record<string, unknown>
    return typeof key === 'string' &&
      key.length <= LONGEST_KEY &&
      (min === null || isNumber(min)) &&
      (max === undefined || isNumber(max))
      ? { key, min, ...(max !== undefined && { max }) }
      : null
  })
  return choice.every((one) => one !== null) ? choice : null
}

export type Rect = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** The widest at a height of 1080 leaves the bag of the game, and the item in it, in sight. */
const SIZE = { width: 1200, least: 960, height: 820 }
/** With less than this, seeing more lines is worth more than seeing the game around it. */
const LEAST_HEIGHT = 640
const MARGIN = 8

/** At the other side of the item, and out of the life, the mana, the map and the effects while there is
 *  room. `seen` is the part of the game the window got: Windows keeps it off the taskbar. */
export function placeWhole(
  cursor: { readonly x: number; readonly y: number },
  game: Rect,
  seen: Rect = game
): Rect {
  const unit = game.height / GAME.height
  const isLeft = cursor.x >= game.x + game.width / 2
  const foot = game.y + game.height - GAME.orbs * unit
  const rooms = [
    { top: game.y + (isLeft ? GAME.effects : GAME.map) * unit, bottom: foot },
    { top: game.y + GAME.effects * unit, bottom: foot },
    { top: seen.y, bottom: seen.y + seen.height }
  ].map((room) => ({
    top: Math.max(room.top, seen.y + MARGIN),
    bottom: Math.min(room.bottom, seen.y + seen.height - MARGIN)
  }))
  const { top, bottom } = rooms.find((room) => room.bottom - room.top >= LEAST_HEIGHT) ?? rooms[2]!
  const wanted = Math.min(SIZE.width, Math.max(SIZE.least, SIZE.width * unit))
  const width = Math.min(wanted, seen.width - 2 * MARGIN)
  const side = Math.min(GAME.side * unit, (game.width - width) / 2)
  const x = isLeft ? game.x + side : game.x + game.width - side - width
  const most = seen.x + seen.width - MARGIN - width
  return {
    x: Math.round(Math.min(Math.max(x, seen.x + MARGIN), most)),
    y: Math.round(top),
    width: Math.floor(width),
    height: Math.floor(Math.min(SIZE.height, bottom - top))
  }
}

/** The bag and the stash of the game, open, at a height of 1080: a little over a third of 1920. They grow
 *  with the height, so a wider screen only has more room between them. */
export const SIDE_PANEL = 666
const COLUMN = { width: 410, least: 380, most: 440, narrowest: 320 }
/** Pushed back this close to its first place, it goes to it. */
const NEAR_HOME = 16

/** From the top to the foot of what is seen of the game, against the bag and, while there is room, clear of
 *  the stash: these are where the whole game puts them. */
export function placeColumn(game: Rect, aside = 0, seen: Rect = game): Rect {
  const unit = game.height / GAME.height
  const between = game.width - 2 * SIDE_PANEL * unit
  const wanted = Math.min(COLUMN.most, Math.max(COLUMN.least, COLUMN.width * unit))
  const width = Math.floor(
    Math.min(wanted, Math.max(COLUMN.narrowest, between), seen.width - 2 * MARGIN)
  )
  const home = game.x + game.width - SIDE_PANEL * unit - width
  const x = Math.min(
    Math.max(home + aside * game.height, seen.x),
    Math.max(seen.x, seen.x + seen.width - width)
  )
  return { x: Math.floor(x), y: seen.y, width, height: seen.height }
}

/** What to keep so that the column is at this place again, also in a game of another size. */
export function asideOf(x: number, game: Rect): number {
  const away = x - placeColumn(game).x
  return Math.abs(away) < NEAR_HOME ? 0 : away / game.height
}
