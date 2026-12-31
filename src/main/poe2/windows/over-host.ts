// The one window over the game. The card of a copied item and the panel are its two parts: it is as
// large as what is on it, and there is none while neither was seen for a while.
import type { BrowserWindow, WebContents } from 'electron'
import { aroundBoth } from '../../../shared/poe2/windows/panel-place'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'

const UNUSED_MS = 3 * 60_000
/** The page empties itself before it is hidden, so that the next item never begins with this one. */
const EMPTYING_MS = 80

type Part = 'card' | 'panel'

export function createOverHost(outside: {
  readonly open: (place: WindowRect) => BrowserWindow
  readonly tell: (window: BrowserWindow) => void
  /** False where no window may show. */
  readonly mayShow: () => boolean
  /** The window is gone, and what was on it. */
  readonly closed: () => void
}) {
  let window: BrowserWindow | null = null
  let isReady = false
  let box: WindowRect | null = null
  const parts: Record<Part, WindowRect | null> = { card: null, panel: null }
  /** Until when it is kept for the next item. The panel alone never keeps it. */
  let keptUntil = 0
  let hiding: NodeJS.Timeout | undefined
  let closing: NodeJS.Timeout | undefined

  function close(): void {
    clearTimeout(hiding)
    clearTimeout(closing)
    parts.card = null
    parts.panel = null
    box = null
    const gone = window
    window = null
    if (gone && !gone.isDestroyed()) {
      gone.destroy()
    }
    outside.closed()
  }

  /** What is seen now, told again. */
  function tell(): void {
    if (!window || !isReady || !(parts.card || parts.panel)) {
      return
    }
    outside.tell(window)
    if (outside.mayShow() && !window.isVisible()) {
      // Inactive: the game keeps the keyboard.
      window.showInactive()
    }
  }

  function put(place: WindowRect): void {
    box = place
    if (!window) {
      const opened = outside.open(place)
      window = opened
      isReady = false
      opened.once('ready-to-show', () => {
        if (window === opened) {
          isReady = true
          tell()
        }
      })
      opened.webContents.on('render-process-gone', () => window === opened && close())
      opened.on('closed', () => window === opened && close())
      return
    }
    window.setBounds(place)
    // Going to a monitor of another scale, the first time still counts in the scale of the last one.
    const now = window.getBounds()
    if (now.width !== place.width || now.height !== place.height) {
      window.setBounds(place)
    }
  }

  return {
    tell,
    close,
    has: (part: Part): boolean => parts[part] !== null,
    isPage: (page: WebContents): boolean => window?.webContents === page,
    /** Where the card is in the window; null while it has the window for itself. */
    cardAt(): WindowRect | null {
      const { card } = parts
      return card && box && (box.width !== card.width || box.height !== card.height)
        ? { ...card, x: card.x - box.x, y: card.y - box.y }
        : null
    },
    show(part: Part, place: WindowRect): void {
      clearTimeout(hiding)
      clearTimeout(closing)
      parts[part] = place
      const around = aroundBoth(parts.card, parts.panel)
      if (around) {
        put(around)
      }
      tell()
    },
    hide(part: Part): void {
      if (!parts[part]) {
        return
      }
      if (part === 'card') {
        keptUntil = Date.now() + UNUSED_MS
      }
      parts[part] = null
      if (window && isReady) {
        outside.tell(window)
      }
      if (parts.card) {
        // It would move for an instant: the window gets small again once the card leaves.
        return
      }
      clearTimeout(hiding)
      hiding = setTimeout(() => {
        if (parts.panel) {
          put(parts.panel)
          return
        }
        window?.hide()
        if (Date.now() >= keptUntil) {
          close()
        }
      }, EMPTYING_MS)
      if (!parts.panel) {
        clearTimeout(closing)
        closing = setTimeout(close, Math.max(EMPTYING_MS, keptUntil - Date.now()))
        closing.unref()
      }
    }
  }
}

export type OverHost = ReturnType<typeof createOverHost>
