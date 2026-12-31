import type { CopiedItemCard } from '../copied-item'
import type { AdjustChoice, AdjustLine } from '../trade/adjust-lines'
import type { PanelUnsought } from './panel'
import { DEFAULT_WHOLE_SHORTCUT, readShortcut } from './shortcut'

export const COPY_OPENS = ['card', 'whole'] as const
/** What a copy in the game opens: the card, or the search with all the lines of the item. */
export type CopyOpens = (typeof COPY_OPENS)[number]

export type WholeSettings = {
  readonly opens: CopyOpens
  /** Opens the whole one of the item copied last, whatever a copy opens. */
  readonly shortcut: string
}
export const DEFAULT_WHOLE: WholeSettings = { opens: 'card', shortcut: DEFAULT_WHOLE_SHORTCUT }

export function readWholeSettings(raw: unknown): WholeSettings {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const shortcut = typeof saved.shortcut === 'string' ? readShortcut(saved.shortcut) : null
  return {
    opens: COPY_OPENS.find((one) => one === saved.opens) ?? DEFAULT_WHOLE.opens,
    shortcut: shortcut?.ok ? shortcut.accelerator : DEFAULT_WHOLE.shortcut
  }
}

/** The whole search over the game, while it is open. */
export type WholeView = {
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

type Rect = {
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
/** What the game keeps for itself at a height of 1080, as in `panel-place.ts`. */
const GAME = { height: 1080, orbs: 236, map: 328, effects: 64, side: 24 }

/** At the other side of the item, and out of the life, the mana, the map and the effects while there is
 *  room. */
export function placeWhole(cursor: { readonly x: number; readonly y: number }, game: Rect): Rect {
  const unit = game.height / GAME.height
  const isLeft = cursor.x >= game.x + game.width / 2
  const foot = game.y + game.height - GAME.orbs * unit
  const rooms = [
    { top: game.y + (isLeft ? GAME.effects : GAME.map) * unit, bottom: foot },
    { top: game.y + GAME.effects * unit, bottom: foot },
    { top: game.y + MARGIN, bottom: game.y + game.height - MARGIN }
  ]
  const { top, bottom } = rooms.find((room) => room.bottom - room.top >= LEAST_HEIGHT) ?? rooms[2]!
  const wanted = Math.min(SIZE.width, Math.max(SIZE.least, SIZE.width * unit))
  const width = Math.min(wanted, game.width - 2 * MARGIN)
  const side = Math.min(GAME.side * unit, (game.width - width) / 2)
  return {
    x: Math.round(isLeft ? game.x + side : game.x + game.width - side - width),
    y: Math.round(top),
    width: Math.floor(width),
    height: Math.floor(Math.min(SIZE.height, bottom - top))
  }
}
