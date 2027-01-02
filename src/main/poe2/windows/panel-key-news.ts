// Said once over the game to who opened the panel with another key before: the key is a new one. It takes
// neither the mouse nor the keyboard.
import type { BrowserWindow, WebContents } from 'electron'
import { NEWS_SIZE, newsPlace } from '../../../shared/poe2/windows/over-place'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import type { GameWindow } from './game-window'
import { whileInFront } from './while-in-front'

/** Seen for less than this, it was not read and comes again. */
const READ_MS = 4_000
const STAY_MS = 12_000

export function createPanelKeyNews(outside: {
  readonly isUntold: () => boolean
  readonly told: () => void
  readonly open: (place: WindowRect) => BrowserWindow
  readonly game: GameWindow
  readonly areaOf: (game: WindowRect | null) => WindowRect
  readonly tell: (window: BrowserWindow) => void
  /** False where no window may show. */
  readonly mayShow: () => boolean
}) {
  let window: BrowserWindow | null = null
  let isLooking = false
  let stop = (): void => {}

  function close(): void {
    stop()
    const gone = window
    window = null
    if (gone && !gone.isDestroyed()) {
      gone.destroy()
    }
  }

  async function show(): Promise<void> {
    if (window || isLooking || !outside.isUntold() || !outside.mayShow()) {
      return
    }
    isLooking = true
    const found = await outside.game.find().catch(() => null)
    isLooking = false
    // Where the game hides it nobody would read it: it waits for another time.
    if (!found || found.hidesOthers || !outside.isUntold()) {
      return
    }
    const opened = outside.open(newsPlace(outside.areaOf(found.place), NEWS_SIZE))
    window = opened
    const timers: NodeJS.Timeout[] = []
    const unfollow = whileInFront(() => outside.game.isFront(found.window), close)
    stop = () => {
      unfollow()
      timers.forEach(clearTimeout)
    }
    opened.once('ready-to-show', () => {
      if (window === opened) {
        outside.tell(opened)
        opened.showInactive()
        timers.push(setTimeout(outside.told, READ_MS), setTimeout(close, STAY_MS))
      }
    })
    opened.webContents.on('render-process-gone', () => window === opened && close())
    opened.on('closed', () => window === opened && close())
  }

  return {
    /** The key of the panel works, with the game in front. */
    keyWorks: (): void =>
      void show().catch((error: unknown) =>
        console.error('[poe2] the new key of the panel was not told', error)
      ),
    /** They already found it. */
    known(): void {
      close()
      if (outside.isUntold()) {
        outside.told()
      }
    },
    isPage: (page: WebContents): boolean => window?.webContents === page,
    close
  }
}
