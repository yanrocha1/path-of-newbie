import { plainName } from '../../../shared/poe2/build-tools'
import { gemsIn, savedSelection, type Poe2Build } from '../../../shared/poe2/build'
import { gemLevelAt, gemUsableFrom, gemXml } from '../build/planner-build'
import type { PlannerGem, PlannerGameData } from '../build/planner-game-data'
import type { SupportGems } from '../swap/support-gems'
import { planSupport } from '../swap/swap-plan'
import type { Refused } from '../swap/swap-plan-parts'
import { active, activeSkills, engineGroup, one, type SwapEdit } from '../swap/swap-xml'
import {
  appendChild,
  applyEdits,
  attributeOf,
  childrenOf,
  endOf,
  setAttribute,
  xmlPlaces,
  type XmlEdit,
  type XmlPlace
} from '../swap/xml-places'
import { orClosest, skillGems } from './engine-names'
import type { BuildChange } from './read-changes'
import { namesToAi, ToolRefused } from './tool-refused'

export type SkillSources = { readonly game: PlannerGameData; readonly supports: SupportGems }

const same = (one: string, other: string): boolean => one.toLowerCase() === other.toLowerCase()

/** Whether the skill counts in the total damage. */
const COUNTS = 'includeInFullDPS'

const skillsOf = (build: Poe2Build) => gemsIn(build, savedSelection(build).skillSetId)

function skillNamed(build: Poe2Build, name: string) {
  const all = skillsOf(build)
  const named = all.filter((gem) => same(gem.name, name))
  const found = named.find(({ enabled }) => enabled) ?? named[0]
  if (!found) {
    throw new ToolRefused(
      `This build has no skill "${name}". ${all.length > 0 ? `It has: ${namesToAi(all.map((gem) => gem.name))}.` : 'It has no skill yet.'}`
    )
  }
  return found
}

export function skillGemNamed(sources: SkillSources, name: string): PlannerGem {
  const gems = skillGems(sources)
  const gem = gems.find((known) => same(known.name, name))
  if (!gem) {
    throw new ToolRefused(
      sources.supports.has(name.toLowerCase())
        ? `"${name}" is a support gem: use a change of kind "support" with its skill.`
        : `There is no skill gem "${name}".${orClosest(
            name,
            gems.map((known) => known.name)
          )}`
    )
  }
  return gem
}

function supportRefused(
  build: Poe2Build,
  sources: SkillSources,
  { skill, add, remove }: BuildChange & { kind: 'support' },
  { reason }: Refused
): ToolRefused {
  const { supports = [] } = skillsOf(build).find((gem) => same(gem.name, skill)) ?? {}
  const has = supports.length > 0 ? `It has: ${namesToAi(supports)}.` : 'It has none.'
  switch (reason) {
    case 'unknown-support':
      return new ToolRefused(
        `There is no support gem "${add}".${orClosest(
          add,
          [...sources.supports.values()].map(({ name }) => name)
        )}`
      )
    case 'support-not-there':
      return new ToolRefused(`${skill} does not have the support "${remove}". ${has}`)
    case 'already-there':
      return new ToolRefused(`${skill} already has the support "${add}".`)
    case 'no-free-socket':
      return new ToolRefused(`${skill} already has 5 supports: also say which to "remove". ${has}`)
    case 'skill-off':
      return new ToolRefused(`${skill} is turned off in this build.`)
    case 'which-skill':
      return new ToolRefused(
        `This build has ${skill} in more than one place, so it is not clear which.`
      )
    default:
      return new ToolRefused(`That support could not be changed in ${skill}.`)
  }
}

/** By the same rules as a swap suggested in the conversation. */
export function supportEdit(
  xml: string,
  build: Poe2Build,
  sources: SkillSources,
  change: BuildChange & { kind: 'support' }
): SwapEdit {
  const { skill, add, remove } = change
  skillNamed(build, skill)
  const plan = planSupport(
    { xml, build, supports: sources.supports },
    { kind: 'support', skill, ...(add && { add }), ...(remove && { remove }) }
  )
  if ('reason' in plan) {
    throw supportRefused(build, sources, change, plan)
  }
  return plan.edit()
}

/** The skill put in or taken out, with the main one still the same. */
export function skillEdits(
  xml: string,
  build: Poe2Build,
  sources: SkillSources,
  { add, remove }: BuildChange & { kind: 'skill' }
): { readonly xml: string; readonly notes: readonly string[] } {
  const notes: string[] = []
  let text = xml
  // What takes the place of a skill counts in the total damage as it did.
  let counts = 'false'
  if (remove) {
    const gem = skillNamed(build, remove)
    const root = xmlPlaces(text)
    const group = activeSkills(text, root)[gem.group - 1]
    const mates = skillsOf(build).filter((other) => other.group === gem.group)
    const edits: XmlEdit[] = []
    if (group && mates.length === 1) {
      const engine = engineGroup(text, gem.group)
      const main = build.character.mainSocketGroup
      counts = attributeOf(text, group, COUNTS) === 'true' ? 'true' : 'false'
      edits.push({ from: group.start, to: endOf(group), text: '' })
      const place = one(root, 'Build')
      if (place && engine !== null && engine < main) {
        edits.push(setAttribute(text, place, 'mainSocketGroup', String(main - 1)))
      } else if (place && engine === main) {
        edits.push(setAttribute(text, place, 'mainSocketGroup', '1'))
        notes.push(`${plainName(gem.name)} was the main skill: say another with "main_skill".`)
      }
    } else {
      const written = build.sets.skills
        .find(({ id }) => id === build.sets.activeSkillSetId)
        ?.groups.find(({ index }) => index === gem.group)
        ?.gems.findIndex(({ name, isSupport }) => !isSupport && same(name, gem.name))
      const old = childrenOf(group, 'Gem')[written ?? -1]
      if (!old) {
        throw new ToolRefused(`${plainName(gem.name)} could not be taken out of this build.`)
      }
      edits.push({ from: old.start, to: endOf(old), text: '' })
    }
    text = applyEdits(text, edits)
  }
  if (add) {
    const gem = skillGemNamed(sources, add)
    if (skillsOf(build).some(({ name }) => same(name, gem.name))) {
      throw new ToolRefused(`This build already has the skill "${gem.name}".`)
    }
    const { level } = build.character
    const root = xmlPlaces(text)
    const skills = one(root, 'Skills')
    const set = skills && (active(text, skills, 'SkillSet', 'activeSkillSet') ?? skills)
    const group = `<Skill enabled="true" mainActiveSkill="1" ${COUNTS}="${counts}">${gemXml(gem, level)}</Skill>`
    text = applyEdits(text, [
      set
        ? appendChild(text, set, group)
        : appendChild(
            text,
            root,
            `<Skills activeSkillSet="1"><SkillSet id="1">${group}</SkillSet></Skills>`
          )
    ])
    notes.push(`${gem.name} went in at gem level ${gemLevelAt(gem, level)}.`)
    if (gemUsableFrom(gem) > level) {
      notes.push(`${gem.name} asks for character level ${gemUsableFrom(gem)}.`)
    }
  }
  return { xml: text, notes }
}

/** The total damage counts the new main skill in the place of the one before, unless it already did:
 *  otherwise it would stay the damage of a skill the build no longer goes by. */
export function mainSkillEdits(xml: string, build: Poe2Build, name: string): string {
  const gem = skillNamed(build, name)
  const root = xmlPlaces(xml)
  const group = activeSkills(xml, root)[gem.group - 1]
  const engine = engineGroup(xml, gem.group)
  const place = one(root, 'Build')
  const isCounted = (skill: XmlPlace | undefined): boolean =>
    skill !== undefined && attributeOf(xml, skill, COUNTS) === 'true'
  const before = activeSkills(xml, root).find(
    (_, at) => engineGroup(xml, at + 1) === build.character.mainSocketGroup
  )
  if (!group || engine === null || !place) {
    throw new ToolRefused(`${plainName(gem.name)} cannot be the main skill of this build.`)
  }
  const mates = skillsOf(build).filter((other) => other.group === gem.group)
  const at = mates.findIndex((mate) => mate.id === gem.id)
  return applyEdits(xml, [
    setAttribute(xml, place, 'mainSocketGroup', String(engine)),
    setAttribute(xml, group, 'mainActiveSkill', String(at + 1)),
    ...(before && before.start !== group.start && isCounted(before) && !isCounted(group)
      ? [setAttribute(xml, before, COUNTS, 'false'), setAttribute(xml, group, COUNTS, 'true')]
      : []),
    ...(gem.enabled ? [] : [setAttribute(xml, group, 'enabled', 'true')])
  ])
}

export function gemLevelEdits(
  xml: string,
  build: Poe2Build,
  sources: SkillSources,
  { skill, value }: BuildChange & { kind: 'gem_level' }
): string {
  const gem = skillNamed(build, skill)
  // A corrupted gem can have one level more than the last one.
  const most = (skillGemNamed(sources, gem.name).maxLevel || 20) + 1
  if (value > most) {
    throw new ToolRefused(`${plainName(gem.name)} goes to level ${most} at most.`)
  }
  const group = build.sets.skills
    .find(({ id }) => id === build.sets.activeSkillSetId)
    ?.groups.find(({ index }) => index === gem.group)
  const at =
    group?.gems.findIndex(({ name, isSupport }) => !isSupport && same(name, gem.name)) ?? -1
  const place = childrenOf(activeSkills(xml, xmlPlaces(xml))[gem.group - 1], 'Gem')[at]
  if (!place || attributeOf(xml, place, 'nameSpec') === null) {
    throw new ToolRefused(`The level of ${plainName(gem.name)} could not be changed.`)
  }
  return applyEdits(xml, [setAttribute(xml, place, 'level', String(value))])
}
