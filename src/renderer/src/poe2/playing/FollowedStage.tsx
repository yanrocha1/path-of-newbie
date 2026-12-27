import { useFollowedStage, usePath } from './path-of-build'

/** The stage of the build goes on with the character's level in whatever tab the person is. */
export function FollowedStage(): null {
  useFollowedStage(usePath())
  return null
}
