// The answer to the item the person copied, over the game for some seconds. The window only shows:
// it takes neither the keyboard nor the mouse, and what is under it gets every click.
import type { BrowserWindow, WebContents } from 'electron'
import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import {
  OVER_SIZE,
  placeBesideCursor,
  hasLeft,
  placeInCorner
} from '../../../shared/poe2/windows/over-place'
import type { OverPlace, OverSettings } from '../../../shared/poe2/windows/windows-state'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import type { GameWindow } from './game-window'

const ANSWERED_MS = 8_000
/** The engine may be starting. Its answer still shows when it comes later. */
const MEASURING_MS = 20_000
/** With the answer there and its value still on the way: the longest the trade site is waited for. */
const VALUING_MS = 45_000
const UNUSED_MS = 3 * 60_000
/** Only while it is on the screen: the person may go to another window. */
const LOOK_MS = 120
/** The page empties itself before it is hidden, so that the next item never begins with this one. */
const EMPTYING_MS = 80

type Point = { x: number; y: number }

type Copy = {
  card: CopiedItemCard
  isAnswered: boolean
  isValuing: boolean
  /** Null while it is looked for, and for good when the game was not in front. */
  over: { game: number; place: WindowRect } | null
  /** Where the pointer was over the item. */
  from: Point
  /** The person moved on, so nothing more known of it brings it back. */
  isLeft: boolean
}

/** Also while it waits for its turn at the trade site. */
const isValuing = ({ worth }: CopiedItemCard): boolean =>
  worth?.is === 'looking' || worth?.is === 'queued'
const stayOf = (copy: Copy): number =>
  !copy.isAnswered ? MEASURING_MS : copy.isValuing ? VALUING_MS : ANSWERED_MS

export function createOverGame(outside: {
  readonly open: (place: WindowRect) => BrowserWindow
  readonly game: GameWindow
  readonly cursor: () => Point
  /** What the card may use of the game's monitor, or of the cursor's when the game's place is unknown. */
  readonly areaOf: (game: WindowRect | null, cursor: Point) => WindowRect
  readonly settings: () => OverSettings
  /** The small window that stays shows the answer itself. */
  readonly isMiniOpen: () => boolean
  /** Whether the game, in front at a new copy, hides whatever shows over it. */
  readonly tellHidden: (isHidden: boolean) => void
  readonly tell: (window: BrowserWindow) => void
  /** False where no window may show. */
  readonly mayShow: () => boolean
}) {
  let window: BrowserWindow | null = null
  let isReady = false
  let isShown = false
  let copy: Copy | null = null
  let leaving: NodeJS.Timeout | undefined
  let looking: NodeJS.Timeout | undefined
  let hiding: NodeJS.Timeout | undefined
  let closing: NodeJS.Timeout | undefined

  function close(): void {
    for (const timer of [leaving, looking, hiding, closing]) {
      clearTimeout(timer)
    }
    isShown = false
    const gone = window
    window = null
    if (gone && !gone.isDestroyed()) {
      gone.destroy()
    }
  }

  function hide(): void {
    if (!isShown) {
      return
    }
    isShown = false
    clearTimeout(leaving)
    clearInterval(looking)
    if (window && isReady) {
      outside.tell(window)
    }
    hiding = setTimeout(() => window?.hide(), EMPTYING_MS)
    clearTimeout(closing)
    closing = setTimeout(close, UNUSED_MS)
    closing.unref()
  }

  function appear(): void {
    if (window && isReady && isShown) {
      outside.tell(window)
      if (outside.mayShow() && !window.isVisible()) {
        // Inactive: the game keeps the keyboard.
        window.showInactive()
      }
    }
  }

  function put(place: WindowRect): void {
    if (!window) {
      const opened = outside.open(place)
      window = opened
      isReady = false
      opened.once('ready-to-show', () => {
        if (window === opened) {
          isReady = true
          appear()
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

  function present(one: Copy, isNew: boolean): void {
    const { over } = one
    one.isLeft ||= hasLeft(one.from, outside.cursor())
    if (
      !over ||
      one.isLeft ||
      !outside.game.isFront(over.game) ||
      !outside.settings().on ||
      outside.isMiniOpen()
    ) {
      hide()
      return
    }
    clearTimeout(hiding)
    clearTimeout(closing)
    isShown = true
    if (isNew || !window) {
      put(over.place)
    }
    appear()
    clearTimeout(leaving)
    leaving = setTimeout(hide, stayOf(one))
    clearInterval(looking)
    looking = setInterval(() => {
      one.isLeft ||= hasLeft(one.from, outside.cursor())
      if (one.isLeft || !outside.game.isFront(over.game)) {
        hide()
      }
    }, LOOK_MS)
  }

  async function begin(card: CopiedItemCard): Promise<void> {
    const cursor = outside.cursor()
    const mine: Copy = {
      card,
      isAnswered: card.result !== null,
      isValuing: isValuing(card),
      over: null,
      from: cursor,
      isLeft: false
    }
    copy = mine
    if (!outside.settings().on || outside.isMiniOpen()) {
      hide()
      return
    }
    const game = await outside.game.find().catch(() => null)
    if (copy !== mine) {
      return
    }
    if (game) {
      outside.tellHidden(game.hidesOthers)
      const where: Record<OverPlace, typeof placeInCorner> = {
        item: placeBesideCursor,
        corner: placeInCorner
      }
      const place = where[outside.settings().place]
      mine.over = {
        game: game.window,
        place: place(cursor, outside.areaOf(game.place, cursor), OVER_SIZE)
      }
    }
    present(mine, true)
  }

  return {
    /** The item copied last, each time more is known of it. Only a new copy brings the window, also a
     *  second one of the same item. */
    show(card: CopiedItemCard | null): void {
      if (!card) {
        copy = null
        hide()
      } else if (copy && copy.card.id === card.id && card.kept && !copy.card.kept && isShown) {
        // Copied again to say it is worn: the confirmation stays where the person is looking.
        copy = {
          ...copy,
          card,
          isAnswered: true,
          isValuing: isValuing(card),
          from: outside.cursor()
        }
        present(copy, false)
      } else if (copy?.card.id !== card.id || (card.kept && !copy.card.kept)) {
        begin(card).catch((error: unknown) =>
          console.error('[poe2] the answer did not show over the game', error)
        )
      } else {
        const isFirstAnswer = card.result !== null && !copy.isAnswered
        copy.isAnswered ||= isFirstAnswer
        const isOtherWait = copy.isAnswered && isValuing(card) !== copy.isValuing
        // It comes some seconds after the answer, and there has to be time to read it too.
        const isServed = card.serves !== undefined && copy.card.serves === undefined
        copy.isValuing = isValuing(card)
        copy.card = card
        // The value never brings back what already left: only the answer does.
        if (copy.over && (isFirstAnswer || ((isOtherWait || isServed) && isShown))) {
          present(copy, false)
        } else {
          appear()
        }
      }
    },
    /** Null while nothing is to be seen. */
    card: (): CopiedItemCard | null => (isShown ? (copy?.card ?? null) : null),
    isPage: (page: WebContents): boolean => window?.webContents === page,
    hide,
    close
  }
}
