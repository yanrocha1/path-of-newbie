import { movesAway } from '../gem-order/gem-asks'
import { skillFacts } from '../gem-order/gem-facts'
import { saidOfGem } from '../gem-order/said-by-author'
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

/** How much a skill may be what a build is about: three for one that deals damage, two for one that does
 *  it while it moves the person away, none for what only helps or moves, and one for what nobody knows. */
export function leadOf(name: string): 0 | 1 | 2 | 3 {
  const role = roleOf(name) ?? ''
  return ['damage', 'minion'].includes(role)
    ? movesAway(name)
      ? 2
      : 3
    : ['curse', 'effect', 'guard', 'move'].includes(role)
      ? 0
      : 1
}

/** A Herald, an aura, a curse or a dash is not what a build is about. What nobody knows may be. */
const mayLead = ({ activeGems }: Poe2SkillGroup): boolean =>
  activeGems.some(({ name }) => leadOf(name) > 0)

const dealsDamage = (group: Poe2SkillGroup): boolean =>
  group.supportGems.some(({ enabled }) => enabled) && leadOf(gemOfGroup(group) ?? '') >= 2

/** With a gem of its own: what an item or the ascendancy gives is there by the way. */
const isOwn = (group: Poe2SkillGroup): boolean =>
  !group.givenBy && !skillFacts(gemOfGroup(group) ?? '')?.source

/** The skill with supports that deals the damage: the first of a planner's file, which is in the order
 *  of the guide, and the one with the most supports of any other. */
function damageGroup(build: Poe2Build, groups: readonly Poe2SkillGroup[]) {
  const all = groups.filter(dealsDamage)
  const own = all.filter(isOwn)
  const supported = bestOf(own.length > 0 ? own : all)
  // Early on the one that deals the damage may have no support yet, and one that moves away has.
  const plain = groups.filter((group) => isOwn(group) && leadIn(group) === 3)
  const found = supported[0] && leadIn(supported[0]) === 3 ? supported : plain
  if (found.length === 0) {
    return build.source.kind === 'planner' ? supported[0] : withMostSupports(supported)
  }
  return build.source.kind === 'planner' ? found[0] : withMostSupports(found)
}

const leadIn = (group: Poe2SkillGroup): number => leadOf(gemOfGroup(group) ?? '')
const bestOf = (groups: readonly Poe2SkillGroup[]): readonly Poe2SkillGroup[] => {
  const most = Math.max(0, ...groups.map(leadIn))
  return groups.filter((group) => leadIn(group) === most)
}

/** The skills the author's own words call the main one, by the level that begins to say it. */
export function saidMains(
  { source, notes }: Poe2Build,
  names: Iterable<string>
): readonly string[] {
  const all = [...names]
  const ofGems = source.kind === 'planner' ? (source.plan?.notes ?? []) : []
  const own = ofGems
    .filter(
      ({ kind, about, skill, text }) =>
        kind === 'gem' && !skill && all.includes(about) && saidOfGem([text], about) === 'main'
    )
    .toSorted((a, b) => b.from - a.from)
    .map(({ about }) => about)
  const said = NAMED_MAIN.exec(notes?.text ?? '')?.[1]?.toLowerCase()
  const named = said === undefined ? [] : all.filter((name) => said.startsWith(name.toLowerCase()))
  return [...own, ...named]
}
/** "Main skill: Some Name", in the notes of the whole build. */
const NAMED_MAIN =
  /^\W*(?:(?:the|your|our|a|sua)\s+)?(?:main|primary|habilidade|skill|ataque)\s+(?:attack|skill|spell|principal)\s*(?::|-|–|=|is|é)\s*(\p{L}.*)$/imu

const withMostSupports = (groups: readonly Poe2SkillGroup[]): Poe2SkillGroup | undefined =>
  groups.toSorted((a, b) => b.supportGems.length - a.supportGems.length)[0]

/** With no supports to tell it by: a skill that deals damage, before a cry or a dash with many. */
function likeliest(groups: readonly Poe2SkillGroup[]): Poe2SkillGroup | undefined {
  const best = bestOf(groups)
  return best[0] && leadIn(best[0]) > 0 ? withMostSupports(best) : undefined
}

/** The group of the skill the build is about, in any of its sets: the one place that says it. It is the
 *  one the file says, the same skill in another set, unless it deals no damage and another one does. */
export function mainGroupOf(build: Poe2Build, skillSetId: string): Poe2SkillGroup | null {
  const { activeSkillSetId } = build.sets
  const groups = groupsOf(build, skillSetId)
  const saved = savedMainGroup(build)
  const names = groups.flatMap((group) => gemOfGroup(group) ?? [])
  const [said] = saidMains(build, names)
  const ofAuthor = said && groups.find((group) => gemOfGroup(group) === said)
  if (ofAuthor) {
    return ofAuthor
  }
  if (skillSetId === activeSkillSetId) {
    const damage = damageGroup(build, groups)
    // In a planner's file it is only the first one: another that stays in place to hit goes before.
    const isPassed =
      saved !== undefined &&
      build.source.kind === 'planner' &&
      leadIn(saved) === 2 &&
      damage !== undefined &&
      leadIn(damage) > 2
    const found = saved && mayLead(saved) && !isPassed ? saved : damage
    return found ?? likeliest(groups) ?? saved ?? withMostSupports(groups) ?? null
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
