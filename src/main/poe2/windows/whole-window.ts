// The whole search over the game. It is the one window there that takes the mouse and the keyboard, so it
// is there only while it is open: it covers the game, a press beside it closes it, and the keyboard goes
// back to the game. Nothing here presses a key or a button in the game.
import type { BrowserWindow, WebContents } from 'electron'
import {
  asideOf,
  placeColumn,
  placeWhole,
  type SearchForm
} from '../../../shared/poe2/windows/whole'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import type { FoundGame, GameWindow } from './game-window'
import { whileInFront } from './while-in-front'

/** Going from the game to it, Windows may say for an instant that nobody is in front. */
const LOOKS_AWAY = 2

const within = (at: WindowRect, area: WindowRect): WindowRect => ({
  ...at,
  x: at.x - area.x,
  y: at.y - area.y
})

export function createWholeWindow(outside: {
  readonly open: (place: WindowRect) => BrowserWindow
  /** It was asked for: what else is open over the game closes. */
  readonly begins: () => void
  readonly game: GameWindow
  readonly cursor: () => { x: number; y: number }
  /** Where the game is on the screen, in its units. */
  readonly areaOf: (game: WindowRect | null) => WindowRect
  /** Which one to open, and how far from its first place the person left the column. */
  readonly form: () => SearchForm
  readonly aside: () => number
  readonly keepAside: (aside: number) => void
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
    /** The same while it is open, whatever is chosen meanwhile. */
    readonly form: SearchForm
    readonly area: WindowRect
    /** The pointer as it opened: it says on which side the item is. */
    readonly cursor: { readonly x: number; readonly y: number }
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

  /** In the window as it is, which Windows may have made smaller than the game, to leave the taskbar. */
  function at(): WindowRect | null {
    if (!now || now.window.isDestroyed()) {
      return null
    }
    const { window, form, area, cursor } = now
    const seen = window.getContentBounds()
    return within(
      form === 'column' ? placeColumn(area, outside.aside(), seen) : placeWhole(cursor, area, seen),
      seen
    )
  }

  function tell(): void {
    if (now && isReady) {
      outside.tell(now.window)
    }
  }

  function put(game: FoundGame): void {
    const area = outside.areaOf(game.place)
    const form = outside.form()
    const window = outside.open(area)
    const keyboard = outside.followKeyboard(window)
    const letEscape = outside.holdEscape(close)
    const stopLooking = whileInFront(
      () => outside.game.isFront(game.window) || window.isFocused(),
      // The person went to another program: that one keeps the keyboard.
      () => close(false),
      LOOKS_AWAY
    )
    now = {
      window,
      form,
      area,
      cursor: outside.cursor(),
      giveBack: keyboard.giveBack,
      end: () => {
        stopLooking()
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
    // The taskbar came, or it left.
    for (const change of ['resize', 'move'] as const) {
      window.on(change as 'resize', () => now?.window === window && tell())
    }
    outside.changed()
  }

  /** Only with the game in front. False when it is not. */
  async function open(): Promise<boolean> {
    if (now) {
      tell()
      return true
    }
    outside.begins()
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

  /** To that place of its window, and the next time it opens too. */
  function push(x: number): void {
    if (now?.form !== 'column') {
      return
    }
    const { area, window } = now
    const seen = window.getContentBounds()
    const aside = asideOf(x + seen.x, area)
    outside.keepAside(asideOf(placeColumn(area, aside, seen).x, area))
    tell()
  }

  return {
    open,
    close,
    tell,
    push,
    form: (): SearchForm | null => now?.form ?? null,
    isOpen: (): boolean => now !== null,
    at,
    isPage: (page: WebContents): boolean => now?.window.webContents === page
  }
}
