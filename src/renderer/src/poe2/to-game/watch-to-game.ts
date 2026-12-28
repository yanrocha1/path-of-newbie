import type { ToGameLook } from '../../../../shared/poe2/to-game'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { forgetLook, lookAgain, takeToGame, useToGame } from './to-game-store'

/** Several changes in a row are one look, and one file. */
const LOOK_AFTER_MS = 400
const WRITE_AFTER_MS = 3_000

const goesAlong = (look: ToGameLook | null): look is ToGameLook => {
  const written = look?.written
  return written?.isOld === true && written.follows && !written.isTouched
}

/** Looks at the build each time it changes, and takes it to the file the person let go along. Main says
 *  no to any other. */
export function watchToGame(): () => void {
  let looking: ReturnType<typeof setTimeout> | undefined
  let writing: ReturnType<typeof setTimeout> | undefined
  /** One that did not work is not tried again until the build changes: the button says it is old. */
  let tried = ''

  const read = (): void => {
    clearTimeout(looking)
    looking = setTimeout(() => void lookAgain(), LOOK_AFTER_MS)
  }
  const isOwn = (): boolean =>
    usePoe2Preferences.getState().character === 'build' && useBuild.getState().build !== null
  const startOver = (): void => {
    forgetLook()
    if (isOwn()) {
      read()
    } else {
      clearTimeout(looking)
    }
  }
  const stops = [
    useBuild.subscribe(({ build }, { build: before }) => {
      if (build === before) {
        return
      }
      // The same one, changed, keeps its button on the screen meanwhile.
      if (build && build.source.importedAt === before?.source.importedAt && isOwn()) {
        read()
      } else {
        startOver()
      }
    }),
    usePoe2Preferences.subscribe(({ character }, { character: before }) => {
      if (character !== before) {
        startOver()
      }
    }),
    useToGame.subscribe(({ look }, { look: before }) => {
      if (look === before) {
        return
      }
      clearTimeout(writing)
      if (goesAlong(look) && look.id !== tried) {
        writing = setTimeout(() => {
          tried = look.id
          void takeToGame(look, 'follow')
        }, WRITE_AFTER_MS)
      }
    })
  ]
  startOver()
  return () => {
    clearTimeout(looking)
    clearTimeout(writing)
    stops.forEach((stop) => stop())
  }
}
