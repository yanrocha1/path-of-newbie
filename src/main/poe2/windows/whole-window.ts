// The whole search over the game. It is the one window there that takes the mouse and the keyboard, so it
// is there only while it is open: it covers the game, a press beside it closes it, and the keyboard goes
// back to the game. Nothing here presses a key or a button in the game.
import type { BrowserWindow, WebContents } from 'electron'
import { placeWhole } from '../../../shared/poe2/windows/whole'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import type { FoundGame, GameWindow } from './game-window'

/** Only while it is open. */
const LOOK_MS = 250
/** Going from the game to it, Windows may say for an instant that nobody is in front. */
const LOOKS_AWAY = 2

export function createWholeWindow(outside: {
  readonly open: (place: WindowRect) => BrowserWindow
  readonly game: GameWindow
  readonly cursor: () => { x: number; y: number }
  /** Where the game is on the screen, in its units. */
  readonly areaOf: (game: WindowRect | null) => WindowRect
  readonly followKeyboard: (window: BrowserWindow) => { look: () => void; giveBack: () => void }
  /** Esc is its own only while it is open. Gives it back. */
  readonly holdEscape: (press: () => void) => () => void
  readonly tellHidden: (isHidden: boolean) => void
  readonly tell: (window: BrowserWindow) => void
  readonly mayShow: () => boolean
  /** It opened or closed. */
  readonly changed: () => void
}) {
  let now: {
    readonly window: BrowserWindow
    readonly at: WindowRect
    readonly giveBack: () => void
    readonly end: () => void
  } | null = null
  let isReady = false
  /** Pressed again before the game was found: the last press counts. */
  let asked = 0

  /** Closed, not hidden: what is not on the screen takes neither the mouse nor memory. */
  function close(isToGame = true): void {
    asked += 1
    const gone = now
    if (!gone) {
      return
    }
    now = null
    isReady = false
    gone.end()
    if (!gone.window.isDestroyed()) {
      if (isToGame) {
        gone.giveBack()
      }
      gone.window.destroy()
    }
    outside.changed()
  }

  function tell(): void {
    if (now && isReady) {
      outside.tell(now.window)
    }
  }

  function put(game: FoundGame): void {
    const area = outside.areaOf(game.place)
    const at = placeWhole(outside.cursor(), area)
    const window = outside.open(area)
    const keyboard = outside.followKeyboard(window)
    const letEscape = outside.holdEscape(close)
    let away = 0
    const looking = setInterval(() => {
      away = outside.game.isFront(game.window) || window.isFocused() ? 0 : away + 1
      if (away >= LOOKS_AWAY) {
        // The person went to another program: that one keeps the keyboard.
        close(false)
      }
    }, LOOK_MS)
    now = {
      window,
      at: { ...at, x: at.x - area.x, y: at.y - area.y },
      giveBack: keyboard.giveBack,
      end: () => {
        clearInterval(looking)
        letEscape()
      }
    }
    window.once('ready-to-show', () => {
      if (now?.window !== window) {
        return
      }
      isReady = true
      tell()
      if (outside.mayShow()) {
        // Inactive: the keys the person still holds go up in the game. A press in it takes the keyboard.
        window.showInactive()
        keyboard.look()
      }
    })
    const lost = (): void => {
      if (now?.window === window) {
        close()
      }
    }
    window.webContents.on('render-process-gone', lost)
    window.webContents.on('unresponsive', lost)
    window.on('closed', lost)
    outside.changed()
  }

  /** Only with the game in front. False when it is not. */
  async function open(): Promise<boolean> {
    if (now) {
      tell()
      return true
    }
    asked += 1
    const mine = asked
    const game = await outside.game.find().catch(() => null)
    if (!game || mine !== asked) {
      return false
    }
    outside.tellHidden(game.hidesOthers)
    // Nobody would see what takes the mouse.
    if (game.hidesOthers) {
      return false
    }
    put(game)
    return true
  }

  return {
    open,
    close,
    tell,
    isOpen: (): boolean => now !== null,
    at: (): WindowRect | null => now?.at ?? null,
    isPage: (page: WebContents): boolean => now?.window.webContents === page
  }
}
