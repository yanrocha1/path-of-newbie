// The one window over the game for the card of a copied item. There is none while no item was copied for
// a while.
import type { BrowserWindow, WebContents } from 'electron'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'

const UNUSED_MS = 3 * 60_000
/** The page empties itself before it is hidden, so that the next item never begins with this one. */
const EMPTYING_MS = 80

/** Going to a monitor of another scale, the first time still counts in the scale of the last one. */
export function putAt(window: BrowserWindow, place: WindowRect): void {
  window.setBounds(place)
  const now = window.getBounds()
  if (now.width !== place.width || now.height !== place.height) {
    window.setBounds(place)
  }
}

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
  let isShown = false
  let hiding: NodeJS.Timeout | undefined
  let closing: NodeJS.Timeout | undefined

  function close(): void {
    clearTimeout(hiding)
    clearTimeout(closing)
    isShown = false
    const gone = window
    window = null
    if (gone && !gone.isDestroyed()) {
      gone.destroy()
    }
    outside.closed()
  }

  /** What is seen now, told again. */
  function tell(): void {
    if (!window || !isReady || !isShown) {
      return
    }
    outside.tell(window)
    if (outside.mayShow() && !window.isVisible()) {
      // Inactive: the game keeps the keyboard.
      window.showInactive()
    }
  }

  function put(place: WindowRect): void {
    if (window) {
      putAt(window, place)
      return
    }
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
  }

  return {
    tell,
    close,
    isShown: (): boolean => isShown,
    isPage: (page: WebContents): boolean => window?.webContents === page,
    show(place: WindowRect): void {
      clearTimeout(hiding)
      clearTimeout(closing)
      isShown = true
      put(place)
      tell()
    },
    hide(): void {
      if (!isShown) {
        return
      }
      isShown = false
      if (window && isReady) {
        outside.tell(window)
      }
      clearTimeout(hiding)
      hiding = setTimeout(() => window?.hide(), EMPTYING_MS)
      clearTimeout(closing)
      closing = setTimeout(close, UNUSED_MS)
      closing.unref()
    }
  }
}
