import type { FilterState, TodoAbout } from '../../../shared/poe2/session-help'
import type { FiltersThere } from './filter-folder'

type Todo = Pick<FilterState, 'todo' | 'todoAbout'>

/** What the person has to do in the game after the file was written; null for nothing new. */
export function todoAfter(of: {
  readonly done: 'same' | 'new' | 'changed'
  readonly there: Pick<FiltersThere, 'isOursInUse' | 'isOtherInUse'>
  readonly now: FilterState['todo']
  readonly about: TodoAbout
  readonly isGameOpen: boolean | null
  /** Another filter went under the app's, by the person's hand. */
  readonly isOtherUnder: boolean
  /** One more piece found is not worth stopping the game for. */
  readonly isWorthTelling: boolean
}): Todo | null {
  const { done, there, now, about, isGameOpen, isOtherUnder, isWorthTelling } = of
  if (done === 'same') {
    return null
  }
  if ((done === 'new' && !there.isOursInUse) || (isOtherUnder && there.isOtherInUse)) {
    return { todo: 'choose', todoAbout: 'build' }
  }
  const isFree = now === null || (now === 'reload' && about !== 'build')
  return isFree && isWorthTelling && (about === 'under' || isGameOpen !== false)
    ? { todo: 'reload', todoAbout: about }
    : null
}
