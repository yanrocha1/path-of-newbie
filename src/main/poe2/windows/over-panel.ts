// The panel over the game: only the person's own shortcut opens it, and closes it. It leaves with the
// game, and while it is closed nothing here runs.
import { placePanel, type PanelPlace } from '../../../shared/poe2/windows/panel-place'
import type { PanelCorner } from '../../../shared/poe2/windows/panel'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import type { GameWindow } from './game-window'
import type { OverHost } from './over-host'

/** Only while it is open. */
const LOOK_MS = 250

export function createOverPanel(outside: {
  readonly host: OverHost
  readonly game: GameWindow
  /** Where the game is on the screen, and what the card may use there. */
  readonly areasOf: (game: WindowRect | null) => { game: WindowRect; card: WindowRect }
  readonly corner: () => PanelCorner
  readonly tellHidden: (isHidden: boolean) => void
  /** It opened or closed. */
  readonly changed: () => void
}) {
  const { host, game } = outside
  let place: PanelPlace | null = null
  let areas: ReturnType<typeof outside.areasOf> | null = null
  let looking: NodeJS.Timeout | undefined
  /** Pressed again before the game was found: the last press counts. */
  let asked = 0

  function closed(): void {
    clearInterval(looking)
    asked += 1
    if (place) {
      place = null
      outside.changed()
    }
  }

  function hide(): void {
    const wasOpen = place !== null
    closed()
    if (wasOpen) {
      host.hide('panel')
    }
  }

  async function open(): Promise<void> {
    asked += 1
    const mine = asked
    const found = await game.find().catch(() => null)
    if (!found || mine !== asked) {
      return
    }
    outside.tellHidden(found.hidesOthers)
    areas = outside.areasOf(found.place)
    place = placePanel(outside.corner(), areas.game, areas.card)
    outside.changed()
    // The card may have needed all the room there is.
    if (!place) {
      return
    }
    host.show('panel', place.part)
    clearInterval(looking)
    looking = setInterval(() => {
      if (!game.isFront(found.window)) {
        hide()
      }
    }, LOOK_MS)
  }

  return {
    hide,
    /** Its window is gone. */
    closed,
    toggle: (): Promise<void> => {
      if (place) {
        hide()
        return Promise.resolve()
      }
      return open()
    },
    /** Another corner was chosen. */
    moved(): void {
      if (place && areas) {
        place = placePanel(outside.corner(), areas.game, areas.card)
        host.show('panel', place.part)
      }
    },
    place: (): PanelPlace | null => place
  }
}
