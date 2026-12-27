import { plainName } from '../../../shared/poe2/build-tools'
import { penaltyOfArea } from '../../../shared/poe2/leveling'
import { gemXml, gemUsableFrom } from '../build/planner-build'
import { PLANNER_TREE_VERSION, type PlannerClass } from '../build/planner-game-data'
import { escapeXml } from '../swap/xml-places'
import { orClosest } from './engine-names'
import { fieldsOf, nameIn, numberIn } from './read-changes'
import { skillGemNamed, type SkillSources } from './skill-changes'
import { ToolRefused } from './tool-refused'

const same = (one: string | null, other: string): boolean =>
  one?.toLowerCase() === other.toLowerCase()

export function whoIs(
  { game }: Pick<SkillSources, 'game'>,
  className: string,
  ascendancy: string
): { readonly who: PlannerClass; readonly ascendancyId: string } {
  const all = [...game.ascendancies]
  // The ascendancy alone also says the class.
  const [id, ascended] = all.find(([, one]) => same(one.ascendancy, ascendancy || className)) ?? []
  const base = [...game.classes.values()].find((one) => same(one.className, className))
  const names = all.flatMap(([, one]) =>
    one.ascendancy && (!base || one.className === base.className) ? [one.ascendancy] : []
  )
  if (ascendancy && !ascended) {
    throw new ToolRefused(`There is no ascendancy "${ascendancy}". There are: ${names.join(', ')}.`)
  }
  if (ascended && base && ascended.className !== base.className) {
    throw new ToolRefused(
      `${ascended.ascendancy} is an ascendancy of ${ascended.className}. Those of ${base.className}: ${names.join(', ')}.`
    )
  }
  const who = ascended ?? base
  if (!who) {
    const names = [...game.classes.values()].map((one) => one.className)
    throw new ToolRefused(
      `There is no class "${plainName(className)}".${orClosest(className, names)} The classes: ${names.join(', ')}.`
    )
  }
  return { who, ascendancyId: ascended && id ? id : '' }
}

/** An empty character in Path of Building's own words: a class, a skill and nothing else. Only names of
 *  the engine's lists go in it. */
export function newBuildXml(
  sources: SkillSources,
  args: unknown
): { readonly xml: string; readonly name: string; readonly notes: readonly string[] } {
  const fields = fieldsOf(args)
  const className = nameIn(fields.class, 'class')
  const skill = nameIn(fields.main_skill, 'main_skill')
  if (!className || !skill) {
    throw new ToolRefused('"class" and "main_skill" are needed.')
  }
  const level = numberIn(fields.level, 'level', 1, 100)
  const { who, ascendancyId } = whoIs(sources, className, nameIn(fields.ascendancy, 'ascendancy'))
  const gem = skillGemNamed(sources, skill)
  const starts = [...sources.game.starts].flatMap(([id, names]) =>
    names.includes(who.className) || (who.ascendancy && names.includes(who.beginsAs ?? ''))
      ? [id]
      : []
  )
  const penalty = penaltyOfArea(level)
  return {
    xml: [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<PathOfBuilding2>',
      `<Build level="${level}" targetVersion="0_1" className="${escapeXml(who.className)}" ascendClassName="${escapeXml(who.ascendancy ?? 'None')}" mainSocketGroup="1"/>`,
      `<Tree activeSpec="1"><Spec title="Default" treeVersion="${PLANNER_TREE_VERSION}" classInternalId="${who.classInternalId}" ascendancyInternalId="${escapeXml(ascendancyId)}" nodes="${starts.join(',')}"/></Tree>`,
      `<Skills activeSkillSet="1"><SkillSet id="1" title="Default"><Skill enabled="true" mainActiveSkill="1" includeInFullDPS="true">${gemXml(gem, level)}</Skill></SkillSet></Skills>`,
      '<Items activeItemSet="1"><ItemSet id="1" title="Default"/></Items>',
      `<Config activeConfigSet="1"><ConfigSet id="1" title="Default"><Input name="resistancePenalty" number="${-penalty}"/></ConfigSet></Config>`,
      '</PathOfBuilding2>'
    ].join('\n'),
    name: `${who.ascendancy ?? who.className} ${gem.name}`,
    notes: [
      'It has no items and no passive points yet, and counts no campaign rewards.',
      ...(gemUsableFrom(gem) > level
        ? [`${gem.name} asks for character level ${gemUsableFrom(gem)}.`]
        : [])
    ]
  }
}
