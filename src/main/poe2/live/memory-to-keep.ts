import { atlasToKeep, type AtlasIds } from './atlas-lines'
import type { LiveMemory } from './live-memory'
import { areasToKeep, withoutStrangers } from './log-events'
import { allSettled } from './marked-points'
import type { NewsRead } from './new-events'
import type { Rebuilt } from './rebuilt'
import { stillHolds } from './said-build'

/** With what the log said since. */
export function afterReading(
  kept: LiveMemory,
  log: string,
  { areas, atlas, events, gains, place, signs }: NewsRead,
  ids: AtlasIds | null
): LiveMemory {
  const inAtlas = atlasToKeep(kept.atlas, atlas, ids)
  return {
    ...kept,
    log,
    place,
    ...(areas.length > 0 && { areas }),
    ...(inAtlas && { atlas: inAtlas }),
    gains,
    ...(signs && { signs }),
    events: events ?? kept.events
  }
}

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
