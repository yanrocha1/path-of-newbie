import type { Poe2PhaseSelection } from '../../../shared/poe2/engine'
import { gemFor, gemStepAt, isGemAllowed, LAST_GEM_STEP } from '../build/planner-build'
import type { PlannerGameData } from '../build/planner-game-data'
import { one } from '../swap/swap-xml'
import {
  applyEdits,
  attributeOf,
  childrenOf,
  setAttribute,
  xmlPlaces,
  type XmlEdit
} from '../swap/xml-places'

const isSupport = (gameId: string): boolean => gameId.includes('/Support')

/** The gems of the stage as somebody of this level can use them: none above the level they can have
 *  today, and those still to come turned off. The main skill stays on, or there is nothing to measure.
 *  Each keeps its place, which is how a step names it. */
export function ownGemsXml(
  saved: string,
  { mainSocketGroup }: Pick<Poe2PhaseSelection, 'mainSocketGroup'>,
  level: number,
  game: PlannerGameData
): string {
  const step = gemStepAt(level)
  const root = xmlPlaces(saved)
  const skills = one(root, 'Skills')
  if (!skills || step >= LAST_GEM_STEP) {
    return saved
  }
  const build = one(root, 'Build')
  const main =
    mainSocketGroup ?? Number((build && attributeOf(saved, build, 'mainSocketGroup')) ?? 1)
  const edits: XmlEdit[] = []
  for (const set of [skills, ...childrenOf(skills, 'SkillSet')]) {
    // The engine does not count a group the person removed.
    const groups = childrenOf(set, 'Skill').filter(
      (group) => attributeOf(saved, group, 'removed') !== 'true'
    )
    for (const [at, group] of groups.entries()) {
      for (const place of childrenOf(group, 'Gem')) {
        const gem = gemFor(attributeOf(saved, place, 'gemId') ?? '', game)
        if (!gem) {
          continue
        }
        const isMain = at + 1 === main && !isSupport(gem.gameId)
        if (!isGemAllowed(gem, level) && !isMain) {
          edits.push(setAttribute(saved, place, 'enabled', 'false'))
        }
        const said = Number(attributeOf(saved, place, 'level')) || 1
        const most = Math.max(gem.tier ?? 0, step, 1)
        if (said > most) {
          edits.push(setAttribute(saved, place, 'level', String(most)))
        }
      }
    }
  }
  return applyEdits(saved, edits)
}

/** Whether what asks for something is a gem nobody of this level can use: it is still to come. */
export const isGemToCome = (name: string, level: number, game: PlannerGameData): boolean => {
  const known = [...game.gems.values()].filter((gem) => gem.name === name)
  return known.length > 0 && !known.some((gem) => isGemAllowed(gem, level))
}
