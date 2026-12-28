import type { FilterState } from '../../../shared/poe2/session-help'
import type { FiltersThere } from './filter-folder'
import type { HelpChoices } from './session-help-file'

type There = Pick<
  FiltersThere,
  'isOursInUse' | 'isOtherInUse' | 'hasFailed' | 'saidAt' | 'oursAt'
> | null

/** What is left to do once the game itself says it is done. That the filter was chosen, its settings say.
 *  That it was loaded again they never do, however new they are: only a game that began after the last
 *  change read the file as it is now. */
export function todoLeft(
  todo: FilterState['todo'],
  there: There,
  launchedAt: number | null
): FilterState['todo'] {
  if (!there?.isOursInUse) {
    return todo
  }
  const isReadAnew = launchedAt !== null && there.oursAt !== null && launchedAt > there.oursAt
  return todo === 'choose' || isReadAnew ? null : todo
}

/** The game may be writing its settings at that very moment, and half a name is another name. */
export const areTheSame = (
  one: Pick<FiltersThere, 'said'> | null,
  other: Pick<FiltersThere, 'said'> | null
): boolean => one !== null && one.said === other?.said

/** What is wrong in the game, by what it last wrote of itself. Nothing while the app still waits for the
 *  person to choose the filter, nor of what they already answered. */
export function wrongInGame(
  { todo, seenAt, quietOther }: Pick<HelpChoices, 'todo' | 'seenAt' | 'quietOther'>,
  there: There,
  isGameOpen: boolean | null
): FilterState['inGame'] {
  if (!there || todo === 'choose' || isGameOpen === false || (there.saidAt ?? 0) <= seenAt) {
    return null
  }
  return there.hasFailed ? 'failed' : there.isOtherInUse && !quietOther ? 'other' : null
}
