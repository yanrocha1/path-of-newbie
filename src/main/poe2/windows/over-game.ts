// The answer to the item the person copied, over the game for some seconds. The window only shows:
// it takes neither the keyboard nor the mouse, and what is under it gets every click.
import type { BrowserWindow } from 'electron'
import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import {
  OVER_SIZE,
  placeBesideCursor,
  hasLeft,
  placeInCorner
} from '../../../shared/poe2/windows/over-place'
import type { PanelCorner } from '../../../shared/poe2/windows/panel'
import { placeApart } from '../../../shared/poe2/windows/panel-place'
import type { OverPlace, OverSettings } from '../../../shared/poe2/windows/windows-state'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import type { GameWindow } from './game-window'
import { createOverHost } from './over-host'
import { createOverPanel } from './over-panel'

const ANSWERED_MS = 8_000
/** The engine may be starting. Its answer still shows when it comes later. */
const MEASURING_MS = 20_000
/** With the answer there and its value still on the way: the longest the trade site is waited for. */
const VALUING_MS = 45_000
/** Only while it is on the screen: the person may go to another window. */
const LOOK_MS = 120

type Point = { x: number; y: number }

type Copy = {
  card: CopiedItemCard
  isAnswered: boolean
  isValuing: boolean
  /** Null while it is looked for, and for good when the game was not in front. */
  over: { game: number; area: WindowRect } | null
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
  /** The game's own place, in the units of the screen. */
  readonly placeOf?: (game: WindowRect) => WindowRect
  readonly corner?: () => PanelCorner
  readonly panelChanged?: () => void
  readonly panelBegins?: () => void
  /** False where no window may show. */
  readonly mayShow: () => boolean
}) {
  let copy: Copy | null = null
  let leaving: NodeJS.Timeout | undefined
  let looking: NodeJS.Timeout | undefined

  function rest(): void {
    clearTimeout(leaving)
    clearInterval(looking)
  }

  const host = createOverHost({
    open: outside.open,
    tell: outside.tell,
    mayShow: outside.mayShow,
    closed: () => {
      rest()
      panel.closed()
    }
  })
  const panel = createOverPanel({
    host,
    game: outside.game,
    areasOf: (game) => {
      const area = outside.areaOf(game, outside.cursor())
      return { game: (game && outside.placeOf?.(game)) ?? area, card: area }
    },
    corner: () => outside.corner?.() ?? 'left-top',
    tellHidden: outside.tellHidden,
    begins: () => outside.panelBegins?.(),
    changed: () => {
      if (panel.place()) {
        makeRoom()
      }
      outside.panelChanged?.()
    }
  })

  function hide(): void {
    rest()
    host.hide('card')
  }

  /** Never one over the other. Where both do not fit, the answer stays: it was asked for last. */
  function placeOf(from: Point, area: WindowRect): WindowRect {
    const where: Record<OverPlace, typeof placeInCorner> = {
      item: placeBesideCursor,
      corner: placeInCorner
    }
    const place = where[outside.settings().place]
    const apart = placeApart(place, from, area, OVER_SIZE, panel.place()?.seen ?? null)
    if (!apart) {
      panel.hide()
    }
    return apart ?? place(from, area, OVER_SIZE)
  }

  /** The panel came, or changed its corner, with the card already there. */
  function makeRoom(): void {
    if (copy?.over && host.has('card')) {
      host.show('card', placeOf(copy.from, copy.over.area))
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
    if (isNew || !host.has('card')) {
      host.show('card', placeOf(one.from, over.area))
    } else {
      host.tell()
    }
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
      mine.over = { game: game.window, area: outside.areaOf(game.place, cursor) }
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
      } else if (
        copy &&
        copy.card.id === card.id &&
        card.kept &&
        !copy.card.kept &&
        host.has('card')
      ) {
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
        if (copy.over && (isFirstAnswer || ((isOtherWait || isServed) && host.has('card')))) {
          present(copy, false)
        } else {
          host.tell()
        }
      }
    },
    /** Null while nothing is to be seen. */
    card: (): CopiedItemCard | null => (host.has('card') ? (copy?.card ?? null) : null),
    cardAt: host.cardAt,
    panel: {
      toggle: panel.toggle,
      hide: panel.hide,
      place: panel.place,
      moved: () => {
        panel.moved()
        makeRoom()
      },
      /** Something it shows changed. */
      tell: () => {
        if (panel.place()) {
          host.tell()
        }
      }
    },
    isPage: host.isPage,
    hide,
    /** The person turned the answer off: only the panel may keep the window. */
    turnedOff: () => (panel.place() ? hide() : host.close()),
    close: host.close
  }
}
