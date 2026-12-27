import type { Poe2Build, Poe2KeptBuild } from '../../../../shared/poe2/build'
import { buildOf, playedBuild, type LiveState } from '../../../../shared/poe2/live'
import { momentOf } from '../build/kept-builds'

/** Whether what the game tells is of another build than this one. */
export function isOfOtherBuild(
  state: LiveState | null,
  build: Poe2Build,
  kept: readonly Poe2KeptBuild[]
): boolean {
  if (kept.length === 0) {
    return false
  }
  const who = playedBuild(state, kept)
  return 'build' in who
    ? momentOf(who.build) !== build.source.importedAt
    : who.is === 'no-build'
      ? true
      : who.is === 'which-build' &&
        !who.among.some((one) => momentOf(one) === build.source.importedAt)
}

/** Whether the app follows the game and none of the characters it knows plays this build: whoever will
 *  play it is still to come. False while anything may hide one of them. */
export function isStillToCome(
  state: LiveState | null,
  build: Poe2Build,
  kept: readonly Poe2KeptBuild[]
): boolean {
  const own = kept.find((one) => momentOf(one) === build.source.importedAt)
  if (!state?.on || state.isReading || state.trouble || state.question || !own) {
    return false
  }
  const { characters } = state
  return (
    own.characters.length === 0 &&
    !characters.some((one) => {
      const who = buildOf(one, kept, characters)
      return who.is === 'build' && who.build.id === own.id
    })
  )
}
