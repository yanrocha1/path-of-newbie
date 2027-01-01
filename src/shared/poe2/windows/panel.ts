import type { CopiedItemCard, LastValue } from '../copied-item'
import type { PlayingNextSet } from './playing-sets'
import { DEFAULT_PANEL_SHORTCUT, readShortcut } from './shortcut'

export const PANEL_CORNERS = ['left-top', 'right-top', 'left-bottom', 'right-bottom'] as const
export type PanelCorner = (typeof PANEL_CORNERS)[number]

/** The panel over the game, that only the person opens. */
export type PanelSettings = {
  /** Off: no shortcut is taken. */
  on: boolean
  shortcut: string
  corner: PanelCorner
}
export const DEFAULT_PANEL: PanelSettings = {
  on: true,
  shortcut: DEFAULT_PANEL_SHORTCUT,
  corner: 'left-top'
}

export const readCorner = (raw: unknown): PanelCorner | undefined =>
  PANEL_CORNERS.find((one) => one === raw)

export function readPanelSettings(raw: unknown): PanelSettings {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const shortcut = typeof saved.shortcut === 'string' ? readShortcut(saved.shortcut) : null
  return {
    on: saved.on !== false,
    shortcut: shortcut?.ok ? shortcut.accelerator : DEFAULT_PANEL.shortcut,
    corner: readCorner(saved.corner) ?? DEFAULT_PANEL.corner
  }
}

/** What one coin is worth in exalted, from the file of the day. */
export type PanelRates = { readonly divine: number; readonly chaos: number; readonly at: number }

export type PanelNext =
  /** The app has not said it since the panel opened. */
  | { readonly is: 'waiting' }
  | { readonly is: 'no-build' }
  /** How many points the person has, or who plays, is not known. */
  | { readonly is: 'who' | 'how-many' }
  | { readonly is: 'all-taken' }
  | {
      readonly is: 'point'
      readonly name: string
      /** What it gives, or why the count may be wrong. */
      readonly line: string | null
      readonly isDoubt: boolean
      readonly sets?: PlayingNextSet
    }

/** Why an item has no value: the person turned the search off, or was not told of it yet. */
export type PanelUnsought = 'off' | 'untold'

export type PanelView = {
  readonly corner: PanelCorner
  /** From the edge of the window to where the panel begins. */
  readonly inset: { readonly x: number; readonly y: number }
  readonly height: number
  readonly scale: number
  readonly shortcut: string
  /** The app looks at what is copied. */
  readonly copies: boolean
  /** The item copied last; `at` is null while it has no value kept. */
  readonly last: {
    readonly card: Pick<
      CopiedItemCard,
      'id' | 'head' | 'about' | 'price' | 'worth' | 'asksWorth' | 'whole'
    >
    readonly at: number | null
  } | null
  readonly unsought: PanelUnsought | null
  /** The person has a value of their own for it in the app; here is the app's. */
  readonly isAdjusted: boolean
  readonly rates: PanelRates | null
  /** The ones before it that have a value, as many as there is room for. */
  readonly before: readonly LastValue[]
  readonly isDearestFirst: boolean
  readonly next: PanelNext
}
