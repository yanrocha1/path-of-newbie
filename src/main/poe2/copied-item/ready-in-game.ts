import type { PobEngineService } from '../engine/pob-engine-service'

/** The first item copied in a game finds the engine open, unless the person does not want the game
 *  followed. Once for each time the game is opened: if it leaves after that, the PC needs its memory. */
export function readyInGame(
  inGame: Pick<PobEngineService['inGame'], 'warmUp'>,
  isFollowing: () => boolean,
  /** Brings the person into the engine that has just opened. */
  makeReady: () => void
) {
  let readyFor: number | null = null
  return {
    entered(game: number): void {
      if (readyFor === game || !isFollowing()) {
        return
      }
      readyFor = game
      void inGame.warmUp().then((end) => {
        // Without memory for it now, there may be when the person comes back to the game. One that
        // fails would only take from the game each time.
        if (end === 'not-now' && readyFor === game) {
          readyFor = null
        } else if (end === 'open') {
          makeReady()
        }
      })
    },
    forget(): void {
      readyFor = null
    }
  }
}
