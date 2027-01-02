// What the person had chosen for the two windows of 0.16 that this one replaces: the small one (F8), that
// was off until asked for, and the panel (F6), that was on.
import { readOpacity, readPanelSettings, DEFAULT_PANEL, type PanelSettings } from './panel'
import { PANEL_CORNERS, PANEL_SIZE, type PanelKept, type Rect } from './panel-place'
import { DEFAULT_PANEL_SHORTCUT, readShortcut } from './shortcut'
import { readWholeSettings } from './whole'

type Raw = Readonly<Record<string, unknown>>
const asRaw = (raw: unknown): Raw => (raw && typeof raw === 'object' ? (raw as Raw) : {})

const OLD_PANEL_KEY = 'F6'
const OLD_MINI_KEY = 'F8'
/** As the small window came. Left like that, it was no choice of the person. */
const OLD_MINI = { width: 380, height: 340, opacity: 90 }

export function readRect(raw: unknown): Rect | null {
  const from = asRaw(raw)
  const [x, y, width, height] = [from.x, from.y, from.width, from.height].map((value) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null
  )
  return x == null || y == null || !width || !height || width < 0 || height < 0
    ? null
    : { x, y, width, height }
}

const cornerOf = (raw: unknown): PanelKept | null => {
  const corner = PANEL_CORNERS.find((known) => known === raw)
  return corner && corner !== 'left-top' ? { corner } : null
}

/** The keys, when they are not the ones it came with. */
function ownKeys(raw: unknown, first: string): string | null {
  const read = typeof raw === 'string' ? readShortcut(raw) : null
  return read?.ok && read.accelerator !== first ? read.accelerator : null
}

/** They opened the panel with other keys in 0.16, and were not told of the ones it has now. */
export function isPanelKeyNew(saved: unknown, { on, shortcut }: PanelSettings): boolean {
  const raw = asRaw(saved)
  if ('panelPlace' in raw) {
    return raw.isPanelKeyNew === true
  }
  const old = asRaw(raw.panel)
  return (
    on && old.on !== false && shortcut !== (ownKeys(old.shortcut, OLD_PANEL_KEY) ?? OLD_PANEL_KEY)
  )
}

export type SavedPanel = { readonly panel: PanelSettings; readonly panelPlace: PanelKept | null }

/** One setting out of two. On when any of them was. What the person changed in one is kept, and when they
 *  changed the same thing in both, the one that was on decides; both on, the one of F8, whose key this
 *  window has. `screenAt`: the monitor a window was on, where the game fills it. */
export function readSavedPanel(
  saved: unknown,
  screenAt: (place: Rect) => { readonly x: number; readonly y: number; readonly width: number }
): SavedPanel {
  const raw = asRaw(saved)
  if ('panelPlace' in raw) {
    const { panelPlace } = raw
    return {
      panel: readPanelSettings(raw.panel),
      panelPlace: readRect(panelPlace) ?? cornerOf(asRaw(panelPlace).corner)
    }
  }
  const [mini, panel] = [asRaw(raw.mini), asRaw(raw.panel)]
  const miniOn = mini.on === true
  const panelOn = panel.on !== false
  const isMiniFirst = miniOn || !panelOn
  const first = <T>(ofMini: T | null, ofPanel: T | null): T | null =>
    isMiniFirst ? (ofMini ?? ofPanel) : (ofPanel ?? ofMini)

  const left = readRect(raw.miniBounds)
  const monitor = left && screenAt(left)
  const isOldSize = left?.width === OLD_MINI.width && left.height === OLD_MINI.height
  const ofMini: PanelKept | null =
    left && monitor
      ? {
          x: left.x - monitor.x,
          y: left.y - monitor.y,
          ...(isOldSize ? PANEL_SIZE : { width: left.width, height: left.height })
        }
      : null

  const wholeKeys = readWholeSettings(raw.whole).shortcut
  const keys = [
    ownKeys(mini.shortcut, OLD_MINI_KEY),
    ownKeys(panel.shortcut, OLD_PANEL_KEY)
    // The whole search has its own keys and keeps them.
  ].map((own) => (own === wholeKeys ? null : own))
  // Else the search of somebody who has it there would stop opening.
  const free = wholeKeys === DEFAULT_PANEL_SHORTCUT ? OLD_PANEL_KEY : DEFAULT_PANEL_SHORTCUT
  return {
    panel: {
      on: miniOn || panelOn,
      shortcut: first(keys[0] ?? null, keys[1] ?? null) ?? free,
      opacity:
        (mini.opacity === OLD_MINI.opacity ? null : readOpacity(mini.opacity)) ??
        DEFAULT_PANEL.opacity
    },
    panelPlace: first(ofMini, cornerOf(panel.corner))
  }
}
