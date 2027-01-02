import type { CopiedItemCard, LastValue } from '../copied-item'
import { DEFAULT_PANEL_SHORTCUT, readShortcut } from './shortcut'

/** The one window over the game, that only the person opens. */
export type PanelSettings = {
  /** Off: no shortcut is taken and no window exists. */
  on: boolean
  shortcut: string
  /** In percent. */
  opacity: number
}
export const DEFAULT_PANEL: PanelSettings = {
  on: true,
  shortcut: DEFAULT_PANEL_SHORTCUT,
  opacity: 100
}

/** Below this it can no longer be read, nor found again. */
export const LEAST_OPACITY = 40
export function readOpacity(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(100, Math.max(LEAST_OPACITY, Math.round(value)))
    : null
}

export function readPanelSettings(raw: unknown): PanelSettings {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const shortcut = typeof saved.shortcut === 'string' ? readShortcut(saved.shortcut) : null
  return {
    on: saved.on !== false,
    shortcut: shortcut?.ok ? shortcut.accelerator : DEFAULT_PANEL.shortcut,
    opacity: readOpacity(saved.opacity) ?? DEFAULT_PANEL.opacity
  }
}

/** What one coin is worth in exalted, from the file of the day. */
export type PanelRates = { readonly divine: number; readonly chaos: number; readonly at: number }

/** Why an item has no value: the person turned the search off, or was not told of it yet. */
export type PanelUnsought = 'off' | 'untold'

/** The tab of the items is scrolled, and who looks for more has the list in the app. */
export const MOST_BEFORE = 12

/** What main alone knows of it: the items and the prices. The rest comes in the app's snapshot. */
export type PanelView = {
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
  /** The ones before it that have a value. */
  readonly before: readonly LastValue[]
  readonly isDearestFirst: boolean
}
