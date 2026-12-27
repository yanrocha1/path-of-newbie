import type { LiveMemory } from './live-memory'
import { areasToKeep, withoutStrangers } from './log-events'
import { allSettled } from './marked-points'
import type { Rebuilt } from './rebuilt'
import { stillHolds } from './said-build'

/** Without what the log settled since, and what says nothing of anybody. */
export function toKeep(next: LiveMemory, now: Rebuilt): LiveMemory {
  const { said, marks, areas, ...rest } = next
  return {
    ...rest,
    ...(marks && { marks: allSettled(marks, now) }),
    ...(said && stillHolds(said, now) && { said }),
    ...(areas && { areas: areasToKeep(areas, now) }),
    events: withoutStrangers(next.events, now)
  }
}
