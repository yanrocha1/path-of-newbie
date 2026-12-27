import { useMemo } from 'react'
import type { Poe2Build, Poe2KeptBuild } from '../../../../shared/poe2/build'
import { playedBuild, type LiveState, type PlayedBuild } from '../../../../shared/poe2/live'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { momentOf, useKeptBuilds } from '../build/kept-builds'
import type { Poe2Texts } from '../i18n/texts'
import { answeredOnce } from './answered-once'
import { ask, useLive } from './live-store'
import { isOtherClass, notFollowingWords } from './live-words'
import { isOfOtherBuild } from './other-build'

/** Which kept build the person is playing, by the same rule the main process judges items with. */
export function usePlayed(): PlayedBuild {
  const state = useLive((all) => all.state)
  const kept = useKeptBuilds((all) => all.kept)
  return useMemo(() => playedBuild(state, kept), [state, kept])
}

/** The build on the screens is not the one being played. */
export function useIsOther(): boolean {
  const state = useLive((all) => all.state)
  const kept = useKeptBuilds((all) => all.kept)
  const build = useBuild((all) => all.build)
  return build !== null && isOfOtherBuild(state, build, kept)
}

/** The build on the screens; null while the person looks at none of theirs. */
export const useShownBuild = (): Poe2Build | null => {
  const isBuild = usePoe2Preferences(({ character }) => character === 'build')
  return useBuild((all) => (isBuild ? all.build : null))
}

export const isSureOf = (state: LiveState | null): boolean =>
  state?.on === true &&
  state.character !== null &&
  !state.question &&
  !state.isSupposed &&
  !state.isReading

/** The kept build of the character in play, when the screens show another. */
export function useBuildToOpen(): Poe2KeptBuild | null {
  const who = usePlayed()
  const build = useShownBuild()
  return who.is === 'build' && momentOf(who.build) !== build?.source.importedAt ? who.build : null
}

export const switchAnswers = answeredOnce('poe2.switch.answered')

/** The build `SwitchOffer` has to offer, and what remembers the answer to it. */
export function useSwitchOffer(): {
  readonly match: Poe2KeptBuild
  readonly question: string
} | null {
  const state = useLive((all) => all.state)
  const build = useShownBuild()
  const match = useBuildToOpen()
  const [shown] = state?.characters ?? []
  return match && shown && build && isSureOf(state)
    ? { match, question: `${shown.id}|${build.source.importedAt}` }
    : null
}

/** The build on the screens is of another class and none of the kept ones is of the character in play:
 *  only then does the person have to bring one. */
export function useLacksBuild(): boolean {
  const state = useLive((all) => all.state)
  const isRead = useKeptBuilds(({ kept }) => kept.length > 0)
  const who = usePlayed()
  const build = useShownBuild()
  return (
    isRead &&
    who.is === 'no-build' &&
    state !== null &&
    build !== null &&
    isOtherClass(state, build)
  )
}

/** Why the build on the screens is not followed, or null while it is. */
export function useNotFollowing(
  text: Pick<Poe2Texts, 't'>,
  build: Poe2Build | null
): string | null {
  const state = useLive((all) => all.state)
  return notFollowingWords(text, state, build, useIsOther())
}

/** The person said which build they are on, for a character the game told nothing of. */
export const tellPlaying = (build: string): Promise<boolean> =>
  ask(() => window.api.poe2Live.playing(build))

/** Says of which build a character of the game is; null for none of those there are now. */
export async function linkCharacter(character: string, build: string | null): Promise<boolean> {
  try {
    await window.api.poe2Build.linkCharacter(character, build)
    return true
  } catch (error) {
    console.error('[poe2] the character was not linked', error)
    return false
  }
}
