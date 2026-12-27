import type { LiveState, Poe2LiveCharacter } from '../../../../shared/poe2/live'
import type { Poe2Build, Poe2KeptBuild } from '../../../../shared/poe2/build'
import { useBuild } from '../build/current-build'
import { tellLiveCharacter } from '../playing/live-character'
import { useLive } from './live-store'
import { useKeptBuilds } from '../build/kept-builds'
import { isElsewhere } from './live-words'
import { isOfOtherBuild } from './other-build'

/** The very character the Tree tab shows, also when this build has no way for it or some points may be
 *  wrong: each screen says so. Nothing when the person plays another build that begins there too, for
 *  each keeps its own progress. */
export function gameForBuild(
  state: LiveState | null,
  build: Poe2Build | null,
  kept: readonly Poe2KeptBuild[] = useKeptBuilds.getState().kept
): Poe2LiveCharacter | null {
  const character = state?.character ?? null
  if (!state || !character || !build) {
    return null
  }
  if (isElsewhere(state, build)) {
    // The last one played says nothing of who plays this build.
    if (state.isSupposed) {
      return null
    }
    return { ...character, elsewhere: true }
  }
  // Before the list of builds came, only the class tells.
  return kept.length > 0 && isOfOtherBuild(state, build, kept) ? null : character
}

/** Hands what the game's log tells to the panel to play beside. */
export function keepPlayingTold(): () => void {
  let state: LiveState | null = null
  let build: Poe2Build | null = null
  let kept: readonly Poe2KeptBuild[] = []
  const tell = (): void => {
    const now = [
      useLive.getState().state,
      useBuild.getState().build,
      useKeptBuilds.getState().kept
    ] as const
    if (now[0] !== state || now[1] !== build || now[2] !== kept) {
      ;[state, build, kept] = now
      tellLiveCharacter(gameForBuild(state, build, kept))
    }
  }
  tell()
  const stops = [useLive.subscribe(tell), useBuild.subscribe(tell), useKeptBuilds.subscribe(tell)]
  return () => {
    stops.forEach((stop) => stop())
    tellLiveCharacter(null)
  }
}
