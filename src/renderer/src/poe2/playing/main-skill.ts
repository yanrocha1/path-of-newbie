import type { ShownGemTips } from '../build/shown-pieces'
import type { Poe2Build } from '../../../../shared/poe2/build'
import type { BuildSelection } from '../../../../shared/poe2/build/build-view'
import { gemOfGroup, mainGroupOf } from '../../../../shared/poe2/build/main-gem'

export type MainSkill = {
  readonly name: string
  /** Null when the file does not say it. */
  readonly level: number | null
  readonly supports: readonly string[]
}

export function mainSkill(build: Poe2Build, skillSetId: string): MainSkill | null {
  const group = mainGroupOf(build, skillSetId)
  const name = group && gemOfGroup(group)
  const gem = group?.activeGems.find((one) => one.name === name)
  return group && gem
    ? {
        name: gem.name,
        level: build.source.kind === 'planner' ? null : gem.level,
        supports: group.supportGems.filter((one) => one.enabled).map((one) => one.name)
      }
    : null
}

/** What comes in and goes out of the main skill between two stages. */
export function skillChange(
  build: Poe2Build,
  now: BuildSelection,
  later: BuildSelection
): { readonly comesIn: readonly string[]; readonly goesOut: readonly string[] } {
  const namesIn = ({ skillSetId }: BuildSelection): readonly string[] => {
    const skill = mainSkill(build, skillSetId)
    return skill ? [skill.name, ...skill.supports] : []
  }
  const [has, wants] = [namesIn(now), namesIn(later)]
  return {
    comesIn: wants.filter((name) => !has.includes(name)),
    goesOut: has.filter((name) => !wants.includes(name))
  }
}

export const exampleSkill = (gem: ShownGemTips | undefined): MainSkill | null =>
  gem
    ? { name: gem.english, level: gem.level, supports: gem.supports.map((one) => one.english) }
    : null
