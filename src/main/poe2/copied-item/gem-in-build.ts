import type { Poe2Build, Poe2Gem } from '../../../shared/poe2/build'
import { gemOfGroup, groupsOf } from '../../../shared/poe2/build/main-gem'
import type { CopiedGemPlace } from '../../../shared/poe2/copied-item'

const MOST_SKILLS = 3

/** Where a gem goes in one of the sets of skills; null when it is not in it. */
function placeIn(build: Poe2Build, setId: string, name: string): CopiedGemPlace | null {
  const has = (gems: readonly Poe2Gem[]): boolean =>
    gems.some((gem) => gem.enabled && gem.name === name)
  // What a piece or the ascendancy gives is no gem of the person's.
  const groups = groupsOf(build, setId)
  if (groups.some((group) => !group.givenBy && gemOfGroup(group) === name)) {
    return { is: 'own', skills: [] }
  }
  const skills = groups
    .filter((group) => has(group.supportGems) || (!group.givenBy && has(group.activeGems)))
    .flatMap((group) => gemOfGroup(group) ?? [])
  return skills.length > 0 ? { is: 'in', skills: [...new Set(skills)].slice(0, MOST_SKILLS) } : null
}

/** Whether the build has this gem, and with which of its skills. */
export function gemInBuild(build: Poe2Build, name: string): CopiedGemPlace {
  const { activeSkillSetId, skills } = build.sets
  const now = placeIn(build, activeSkillSetId, name)
  const isLater = !now && skills.some(({ id }) => placeIn(build, id, name) !== null)
  return now ?? { is: isLater ? 'later' : 'none', skills: [] }
}
