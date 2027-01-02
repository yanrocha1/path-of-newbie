import { NOBODY, unwrittenIn, type LevelingPerson } from '../../../shared/poe2/leveling'
import type { LiveState } from '../../../shared/poe2/live'
import type { PassivePoints } from '../live/passive-points'

/** What the game told of the character in play, as the plan needs it. */
export function personOf(
  { character, campaign, clues }: LiveState,
  points: PassivePoints | null
): LevelingPerson {
  const ascended = (character?.taken ?? []).filter((id) => {
    const point = points?.byId.get(id)
    return point?.ascendancy && !point.isAscendancyStart
  })
  return {
    ...NOBODY,
    level: character?.level ?? null,
    act: campaign?.act ?? null,
    actNow: campaign?.actNow ?? null,
    rewards: new Set(campaign?.rewards),
    absent: new Set(campaign?.absent),
    unwritten: unwrittenIn(campaign),
    // Two points for each trial passed, spent or not.
    ascended: Math.max(ascended.length, 2 * (campaign?.trials ?? 0)),
    ...(clues && { clues }),
    // The first ones may only be supposed from the build, which proves nothing.
    taken: character?.taken && character.source !== 'build-file' ? new Set(character.taken) : null
  }
}

/** Two alike show the same plan. */
export const personKey = (person: LevelingPerson): string =>
  JSON.stringify({
    ...person,
    rewards: [...person.rewards],
    absent: [...(person.absent ?? [])],
    taken: person.taken && [...person.taken]
  })
