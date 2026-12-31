import { skillFacts } from '../gem-order/gem-facts'
import type { Poe2Build, Poe2SkillGroup } from './build-types'

export const gemOfGroup = (group: Poe2SkillGroup): string | undefined =>
  (group.activeGems[group.mainActiveSkill - 1] ?? group.activeGems[0])?.name

/** The groups of a set that are in use, by its id. */
export const groupsOf = ({ sets }: Poe2Build, id: string): readonly Poe2SkillGroup[] =>
  (sets.skills.find((set) => set.id === id)?.groups ?? []).filter(
    (group) => group.enabled && group.activeGems.length > 0
  )

/** The group the file says the build is about, which it says only of the set it was saved with. The
 *  app itself writes the first one in a planner's file, which says none. */
const savedMainGroup = (build: Poe2Build): Poe2SkillGroup | undefined =>
  groupsOf(build, build.sets.activeSkillSetId).find(
    ({ index }) => index === build.character.mainSocketGroup
  )

const roleOf = (name: string): string | undefined => skillFacts(name)?.role

/** How much a skill may be what a build is about: two for one that deals damage, none for what only
 *  helps or moves, and one for what nobody knows. */
export function leadOf(name: string): 0 | 1 | 2 {
  const role = roleOf(name) ?? ''
  return ['damage', 'minion'].includes(role)
    ? 2
    : ['curse', 'effect', 'guard', 'move'].includes(role)
      ? 0
      : 1
}

/** A Herald, an aura, a curse or a dash is not what a build is about. What nobody knows may be. */
const mayLead = ({ activeGems }: Poe2SkillGroup): boolean =>
  activeGems.some(({ name }) => leadOf(name) > 0)

const dealsDamage = (group: Poe2SkillGroup): boolean =>
  group.supportGems.some(({ enabled }) => enabled) && leadOf(gemOfGroup(group) ?? '') === 2

/** With a gem of its own: what an item or the ascendancy gives is there by the way. */
const isOwn = (group: Poe2SkillGroup): boolean =>
  !group.givenBy && !skillFacts(gemOfGroup(group) ?? '')?.source

/** The skill with supports that deals the damage: the first of a planner's file, which is in the order
 *  of the guide, and the one with the most supports of any other. */
function damageGroup(build: Poe2Build, groups: readonly Poe2SkillGroup[]) {
  const all = groups.filter(dealsDamage)
  const own = all.filter(isOwn)
  const found = own.length > 0 ? own : all
  return build.source.kind === 'planner' ? found[0] : withMostSupports(found)
}

const withMostSupports = (groups: readonly Poe2SkillGroup[]): Poe2SkillGroup | undefined =>
  groups.toSorted((a, b) => b.supportGems.length - a.supportGems.length)[0]

/** With no supports to tell it by: a skill that deals damage, before a cry or a dash with many. */
function likeliest(groups: readonly Poe2SkillGroup[]): Poe2SkillGroup | undefined {
  const most = Math.max(0, ...groups.map((group) => leadOf(gemOfGroup(group) ?? '')))
  return most === 0
    ? undefined
    : withMostSupports(groups.filter((group) => leadOf(gemOfGroup(group) ?? '') === most))
}

/** The group of the skill the build is about, in any of its sets: the one place that says it. It is the
 *  one the file says, the same skill in another set, unless it deals no damage and another one does. */
export function mainGroupOf(build: Poe2Build, skillSetId: string): Poe2SkillGroup | null {
  const { activeSkillSetId } = build.sets
  const groups = groupsOf(build, skillSetId)
  const saved = savedMainGroup(build)
  if (skillSetId === activeSkillSetId) {
    const said = saved && mayLead(saved) ? saved : damageGroup(build, groups)
    return said ?? likeliest(groups) ?? saved ?? withMostSupports(groups) ?? null
  }
  const main = mainGroupOf(build, activeSkillSetId)
  const name = main && gemOfGroup(main)
  const same = groups.find((group) => gemOfGroup(group) === name)
  return (
    (same && mayLead(same) ? same : damageGroup(build, groups)) ??
    likeliest(groups) ??
    same ??
    withMostSupports(groups) ??
    null
  )
}

export function mainGemOf(build: Poe2Build): string | undefined {
  const main = mainGroupOf(build, build.sets.activeSkillSetId)
  return main ? gemOfGroup(main) : undefined
}

/** The place of the main skill for the engine, only when the one the file says cannot be it: the engine
 *  finds that one by itself, also one that is not in the list, as what an item gives. */
export function otherMainPlace(build: Poe2Build): number | undefined {
  const saved = savedMainGroup(build)
  const index = mainGroupOf(build, build.sets.activeSkillSetId)?.index
  return !saved || saved.index === index ? undefined : index
}
