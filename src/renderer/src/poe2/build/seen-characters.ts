import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import { buildOf, type LiveOption, type LiveState } from '../../../../shared/poe2/live'

/** The characters of the game that play this build, the one in play first: those the person linked and
 *  those only it goes with. */
export function charactersOf(
  build: Poe2KeptBuild,
  kept: readonly Poe2KeptBuild[],
  state: LiveState | null
): readonly LiveOption[] {
  const seen = state?.characters ?? []
  return seen.filter((one) => {
    const who = buildOf(one, kept, seen)
    return who.is === 'build' && who.build.id === build.id
  })
}

/** How many points a character has: the person's own number comes before the one read. */
export function pointsOfCharacter(one: LiveOption, state: LiveState | null): number | null {
  const isShown = state?.characters[0]?.id === one.id && !state.question
  return (isShown ? state.character?.said : undefined) ?? one.points
}
