// What the whole search shows and does: the item copied last, its lines and what the site has for sale.
import { globalShortcut, screen } from 'electron'
import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { AdjustLine } from '../../../shared/poe2/trade'
import type { GlanceAct, GlanceView } from '../../../shared/poe2/windows/glance'
import { formOf, type WholeView } from '../../../shared/poe2/windows/whole'
import { isWindowlessLaunch } from '../../window/activation/foreground-activation-policy'
import { areasOfGame, openAboveGame } from './above-game'
import { copiedShown } from './copied-shown'
import { createGameWindow } from './game-window'
import { followKeyboard } from './keyboard-return'
import { panelSources } from './panel-sources'
import { showOverGame } from './show-over-game'
import { sendView } from './tell-windows'
import { createWholeWindow } from './whole-window'
import { savedWindows, saveWindows } from './windows-store'

/** What it asks of the item copied last. Each search is of a copy or of a press of the person. */
export type WholeDoor = {
  readonly card: () => CopiedItemCard | null
  readonly linesOf: (card: CopiedItemCard) => Promise<readonly AdjustLine[] | null>
  /** It shows what the value came from. The site is asked nothing. */
  readonly opened: (id: string) => void
  readonly search: (id: string, choice: unknown) => void
}

function holdEscape(press: () => void): () => void {
  // Taken by another program, the page itself still closes on it.
  const isOurs = globalShortcut.register('Escape', press)
  return () => {
    if (isOurs) {
      globalShortcut.unregister('Escape')
    }
  }
}

export function wholeSearch(outside: {
  readonly view: () => GlanceView
  /** It was asked for: what else is open over the game closes. */
  readonly begins: () => void
  readonly tellHidden: (isHidden: boolean) => void
  readonly changed: () => void
}) {
  let door: WholeDoor | null = null
  /** The lines of the item that is there, marked by the search its value came from. */
  let read: {
    readonly id: string
    readonly search: string | undefined
    readonly lines: WholeView['lines']
  } | null = null

  const unsought = (): WholeView['unsought'] => panelSources.now().unsought()
  const shown = (): CopiedItemCard | null => door?.card() ?? null

  const window = createWholeWindow({
    open: (place) => openAboveGame('whole', place),
    begins: outside.begins,
    game: createGameWindow(),
    cursor: () => screen.getCursorScreenPoint(),
    areaOf: (game) => {
      const areas = areasOfGame(game, screen.getCursorScreenPoint())
      return areas.game ?? areas.usable
    },
    form: () => formOf(savedWindows().whole.opens),
    aside: () => savedWindows().whole.aside,
    keepAside: (aside) => saveWindows({ whole: { ...savedWindows().whole, aside } }),
    followKeyboard,
    holdEscape,
    tellHidden: outside.tellHidden,
    tell: (page) => sendView(page, view),
    mayShow: () => !isWindowlessLaunch(),
    show: showOverGame,
    changed: () => {
      if (!window.isOpen()) {
        read = null
      }
      outside.changed()
    }
  })

  function view(): GlanceView {
    const at = window.at()
    const form = window.form()
    const card = shown()
    return {
      ...outside.view(),
      // It has no use for the conversation nor for what was typed.
      snapshot: null,
      question: { id: '', text: '', state: null, elsewhere: null },
      copied: null,
      lastCopied: null,
      whole: at &&
        form && {
          form,
          at,
          shortcut: savedWindows().whole.shortcut,
          card,
          lines: card && read?.id === card.id ? read.lines : 'reading',
          unsought: unsought()
        }
    }
  }

  /** Again when the value came from another search. What the person marked stays: the page keeps it. */
  function readLines(): void {
    const card = shown()
    const search =
      card?.worth && 'search' in card.worth ? JSON.stringify(card.worth.search) : undefined
    const isRead = read?.id === card?.id && (search === undefined || read?.search === search)
    if (!card || !door || isRead) {
      return
    }
    const { id } = card
    const mine = (read = { id, search, lines: read?.id === id ? read.lines : 'reading' })
    door
      .linesOf(card)
      .catch((error: unknown) => {
        console.error('[poe2] the lines of the item did not open', error)
        return null
      })
      .then((lines) => {
        if (read === mine) {
          read = { id, search, lines: lines ?? 'none' }
          window.tell()
        }
      })
      .catch((error: unknown) => console.error('[poe2] the lines were not shown', error))
  }

  async function open(): Promise<void> {
    if (await window.open()) {
      readLines()
      window.tell()
    }
  }
  const tryOpen = (): Promise<void> =>
    open().catch((error: unknown) => console.error('[poe2] the whole search did not open', error))

  let last: Pick<CopiedItemCard, 'id' | 'whole'> | null = null

  return {
    feed(given: WholeDoor): void {
      door = given
    },
    view,
    isPage: window.isPage,
    isOpen: window.isOpen,
    tell: window.tell,
    close: window.close,
    /** The person's shortcut: the item copied last, whatever a copy opens. */
    async press(): Promise<void> {
      if (window.isOpen()) {
        window.close()
        return
      }
      await tryOpen()
      const card = shown()
      if (window.isOpen() && card) {
        door?.opened(card.id)
      }
    },
    /** The item copied last, each time more is known of it. */
    show(card: CopiedItemCard | null): void {
      const isNew = card !== null && card.id !== last?.id
      // The app knew no lines to ask for, and shows the simple card instead.
      const isSimple = card !== null && !card.whole && (isNew || last?.whole === true)
      last = card
      if (card?.whole && isNew) {
        void tryOpen()
      } else if (window.isOpen() && (!card || isSimple)) {
        window.close()
      } else {
        readLines()
        window.tell()
      }
    },
    act(act: GlanceAct): void {
      if (act.name === 'hide') {
        window.close()
      } else if (act.name === 'whole-push') {
        window.push(act.x)
      } else if (act.name === 'whole-search') {
        door?.search(act.id, act.choice)
      } else if (act.name === 'item-search') {
        copiedShown.act(act)
      } else {
        throw new Error('Blocked by Path of Newbie: this window only searches')
      }
    }
  }
}
