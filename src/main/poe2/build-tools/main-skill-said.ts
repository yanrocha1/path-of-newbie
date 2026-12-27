import type { Poe2Build } from '../../../shared/poe2/build'
import { plainName } from '../../../shared/poe2/build-tools'
import { activeSkills, engineGroup } from '../swap/swap-xml'
import { attributeOf, xmlPlaces } from '../swap/xml-places'
import type { ChosenBuild } from './choose-build'
import type { MeasuredBuild } from './measure-build'

type Text = Pick<ChosenBuild, 'xml' | 'build'>

/** The skill the build's own text calls the main one; null when it names none. */
function mainSkillSaid({ xml, build }: Text): string | null {
  const { mainSocketGroup } = build.character
  const at = activeSkills(xml, xmlPlaces(xml)).findIndex(
    (_, index) => engineGroup(xml, index + 1) === mainSocketGroup
  )
  const place = activeSkills(xml, xmlPlaces(xml))[at]
  const group = groupsOf(build).find(({ index }) => index === at + 1)
  const which = Number(place && attributeOf(xml, place, 'mainActiveSkill')) || 1
  return group?.activeGems[which - 1]?.name ?? group?.activeGems[0]?.name ?? null
}

const groupsOf = ({ sets }: Poe2Build) =>
  sets.skills.find(({ id }) => id === sets.activeSkillSetId)?.groups ?? []

/** Whether nobody said another main skill: neither the person, through a change, nor another build. */
export function isSameSkillSaid(from: Text, then: Text): boolean {
  return mainSkillSaid(from) === mainSkillSaid(then)
}

type Before = { readonly from: Text; readonly before: MeasuredBuild }

/** Said when the main skill went away without anybody saying another, as with the item that gave it. */
export function skillLeft(
  { from, before }: Before,
  { chosen, measured }: { readonly chosen: Text; readonly measured: MeasuredBuild }
): readonly string[] {
  const [was, is] = [before, measured].map(({ stats }) => plainName(stats.phase.mainSkill))
  return was && was !== is && isSameSkillSaid(from, chosen)
    ? [
        `The main skill "${was}" is not found after this change: what gave it may have gone.${is ? ` The engine goes by "${is}" instead, which is another skill.` : ''} Its damage is not compared: tell the player that this change seems to take "${was}" away.`
      ]
    : []
}

/** Measured with the main skill of the build it is compared with, unless another one was said. The
 *  engine takes whatever is in its place when that skill is not there by its own means. */
export async function measuredBeside(
  { from, before }: Before,
  then: Text,
  measure: (mainGroup?: number) => Promise<MeasuredBuild>
): Promise<MeasuredBuild> {
  const first = await measure()
  const { mainSkill, mainSocketGroup } = before.stats.phase
  if (first.stats.phase.mainSkill === mainSkill || !isSameSkillSaid(from, then)) {
    return first
  }
  const again = await measure(mainSocketGroup)
  return again.stats.phase.mainSkill === mainSkill ? again : first
}
