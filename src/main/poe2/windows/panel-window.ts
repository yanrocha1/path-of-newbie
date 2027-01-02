// The one window over the game that the person opens with their own shortcut, and closes with it. It takes
// the mouse and never the keyboard: Windows does not activate it, so the game stays the one that is
// played. It leaves with the game, and while it is closed nothing here runs and no window exists.
import type { BrowserWindow, WebContents } from 'electron'
import { fromGame, panelIn, pulled, type PanelKept } from '../../../shared/poe2/windows/panel-place'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import type { GameWindow } from './game-window'
import { putAt } from './over-host'
import type { PanelGuard } from './panel-guard'
import { BEAT_MS } from './panel-guard-signals'
import { whileInFront } from './while-in-front'

/** Its page asks every two seconds whether the app is there (`use-app-alive.ts`). */
const MOST_QUIET = 8_000 / BEAT_MS

type Point = { readonly x: number; readonly y: number }
const isSame = (one: WindowRect, other: WindowRect): boolean =>
  one.x === other.x && one.y === other.y && one.width === other.width && one.height === other.height

export function createPanelWindow(outside: {
  /** Made so that it can never have the keyboard. */
  readonly open: (place: WindowRect) => BrowserWindow
  readonly game: GameWindow
  /** Where the game is on the screen, in its units. */
  readonly areaOf: (game: WindowRect | null) => WindowRect
  readonly cursor: () => Point
  readonly kept: () => PanelKept | null
  readonly keep: (place: PanelKept | null) => void
  readonly tell: (window: BrowserWindow) => void
  /** False where no window may show. */
  readonly mayShow: () => boolean
  readonly tellHidden: (isHidden: boolean) => void
  /** It was asked for: what else is open over the game closes. */
  readonly begins: () => void
  /** It opened or closed. */
  readonly changed: () => void
  /** It is in another place. */
  readonly moved: () => void
  readonly guard: PanelGuard
}) {
  let window: BrowserWindow | null = null
  let isReady = false
  let game: WindowRect | null = null
  let at: WindowRect | null = null
  let held: { how: 'move' | 'size'; at: WindowRect; mouse: Point } | null = null
  let stopLooking = (): void => {}
  let checking: NodeJS.Timeout | undefined
  /** For how many looks its page has said nothing. */
  let quiet = 0
  /** Pressed again before the game was found: the last press counts. */
  let asked = 0

  function close(): void {
    stopLooking()
    clearInterval(checking)
    asked += 1
    const gone = window
    if (!gone) {
      return
    }
    drop()
    window = null
    at = null
    outside.guard.rest()
    if (!gone.isDestroyed()) {
      gone.destroy()
    }
    outside.changed()
  }

  function put(place: WindowRect): void {
    if (window && at && !isSame(place, at)) {
      at = place
      putAt(window, place)
      outside.moved()
    }
  }

  function drop(): void {
    if (held && at && game && !isSame(held.at, at)) {
      outside.keep(fromGame(at, game))
    }
    held = null
  }

  /** One that stopped, or that draws nothing, would only take the clicks of the game. */
  function check(): void {
    quiet += 1
    if (!outside.guard.isWell() || quiet > MOST_QUIET) {
      console.error('[poe2] the panel had stopped and was closed')
      close()
    }
  }

  async function open(): Promise<void> {
    outside.begins()
    asked += 1
    const mine = asked
    const found = await outside.game.find().catch(() => null)
    if (!found || mine !== asked) {
      return
    }
    outside.tellHidden(found.hidesOthers)
    game = outside.areaOf(found.place)
    at = panelIn(game, outside.kept())
    const opened = outside.open(at)
    window = opened
    isReady = false
    quiet = 0
    outside.guard.watch(opened)
    clearInterval(checking)
    checking = setInterval(check, BEAT_MS)
    opened.once('ready-to-show', () => {
      if (window === opened) {
        isReady = true
        outside.tell(opened)
        if (outside.mayShow()) {
          // Inactive: the game keeps the keyboard.
          opened.showInactive()
        }
      }
    })
    opened.webContents.on('render-process-gone', () => window === opened && close())
    opened.on('closed', () => window === opened && close())
    stopLooking()
    stopLooking = whileInFront(() => outside.game.isFront(found.window), close)
    outside.changed()
  }

  return {
    close,
    toggle: (): Promise<void> => {
      if (window) {
        close()
        return Promise.resolve()
      }
      return open()
    },
    isOpen: (): boolean => window !== null,
    isPage: (page: WebContents): boolean => window?.webContents === page,
    place: (): WindowRect | null => at,
    /** Its page is there, and can draw. */
    heard(): void {
      quiet = 0
    },
    tell(): void {
      if (window && isReady) {
        outside.tell(window)
      }
    },
    /** The person took it by its top or by its corner. */
    hold(how: 'move' | 'size'): void {
      held = at && { how, at, mouse: outside.cursor() }
    },
    pull(): void {
      if (held && game) {
        put(pulled(held.how, held, outside.cursor(), game))
      }
    },
    drop,
    /** Back to its first place and size. */
    reset(): void {
      held = null
      outside.keep(null)
      if (game) {
        put(panelIn(game, null))
      }
    }
  }
}
