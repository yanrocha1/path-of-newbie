// The panel over the game: only the person's own shortcut opens it, and closes it. It leaves with the
// game, and while it is closed nothing here runs.
import { placePanel, type PanelPlace } from '../../../shared/poe2/windows/panel-place'
import type { PanelCorner } from '../../../shared/poe2/windows/panel'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import type { GameWindow } from './game-window'
import type { OverHost } from './over-host'
import { whileInFront } from './while-in-front'

export function createOverPanel(outside: {
  readonly host: OverHost
  readonly game: GameWindow
  /** Where the game is on the screen, and what the card may use there. */
  readonly areasOf: (game: WindowRect | null) => { game: WindowRect; card: WindowRect }
  readonly corner: () => PanelCorner
  readonly tellHidden: (isHidden: boolean) => void
  /** It was asked for: what else is open over the game closes. */
  readonly begins: () => void
  /** It opened or closed. */
  readonly changed: () => void
}) {
  const { host, game } = outside
  let place: PanelPlace | null = null
  let areas: ReturnType<typeof outside.areasOf> | null = null
  let stopLooking = (): void => {}
  /** Pressed again before the game was found: the last press counts. */
  let asked = 0

  function closed(): void {
    stopLooking()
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
    outside.begins()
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
    stopLooking()
    stopLooking = whileInFront(() => game.isFront(found.window), hide)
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
