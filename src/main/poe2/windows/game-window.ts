// The number and the place of the game's window, for the answer that shows over it. Whether the game is
// in front is what live/game-front.ts says.
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { gameFront, type GameFront } from '../live/game-front'
import { windowsInFront, type WindowInFront, type WindowNumber } from './windows-in-front'

export type FoundGame = {
  readonly window: WindowNumber
  readonly place: WindowRect | null
  /** In exclusive full screen: Windows shows nothing over it. */
  readonly hidesOthers: boolean
}

export type GameWindow = {
  /** The game's window, only while it is the one in front. */
  readonly find: () => Promise<FoundGame | null>
  readonly isFront: (window: WindowNumber) => boolean
}

export function createGameWindow(
  load: () => WindowInFront | null = windowsInFront,
  game: Pick<GameFront, 'find'> = gameFront
): GameWindow {
  return {
    async find() {
      const windows = load()
      const window = windows?.front() ?? 0
      if (!windows || window === 0 || !(await game.find())) {
        return null
      }
      const found = { window, place: windows.placeOf(window), hidesOthers: windows.isScreenTaken() }
      // Asked last: what Windows says of the screen is of the game only while it is in front.
      return windows.front() === window ? found : null
    },
    isFront: (window) => load()?.front() === window
  }
}
