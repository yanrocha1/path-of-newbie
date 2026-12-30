import { officialGem } from '../build/game-names'
import { FAMILY, type AskedAt } from '../live/level-news'
import { span } from './act-levels'
import type { ActGem, ActSkill } from './guide-acts'
import type { LevelingActId } from './leveling-types'

type Skills = AskedAt['skills']

/** One skill for another. With more than one at the same level, only the main ones surely are. */
function swapAt(before: Skills, now: Skills): { left: string; came: string } | null {
  const left = [...before.keys()].filter((skill) => !now.has(skill))
  const came = [...now.keys()].filter((skill) => !before.has(skill))
  const [oldMain, newMain] = [before.keys().next().value, now.keys().next().value]
  const isMain = left[0] === oldMain && came[0] === newMain
  const isSure = (left.length === 1 && came.length === 1) || isMain
  return isSure && left[0] && came[0] && officialGem(left[0]) !== null
    ? { left: left[0], came: came[0] }
    : null
}

/** What the skills of an act are at its end, each with the level it comes in and what it takes the
 *  place of. Null where the guide says nothing. */
export function skillsIn(
  act: LevelingActId,
  first: number,
  last: number,
  at: (level: number) => AskedAt
): readonly ActSkill[] | null {
  const { from, end } = span(act)
  if (first > end || from > last) {
    return null
  }
  const begin = Math.max(from, first)
  const stop = Math.min(end, last)
  const seen = new Map<string, ActGem>()
  let before: AskedAt['skills'] = begin > first ? at(begin - 1).skills : new Map()
  for (let level = begin; level <= stop; level += 1) {
    const now = at(level).skills
    const swapped = swapAt(before, now)
    for (const [skill, { supports }] of now) {
      const had = before.get(skill)
      if (!had && !seen.has(skill)) {
        const instead = swapped?.came === skill ? swapped.left : null
        seen.set(skill, { gem: skill, level, instead, why: null })
      }
      const left = [...(had?.supports ?? [])].filter((one) => !supports.has(one))
      for (const gem of supports) {
        const key = `${skill}\n${gem}`
        if (!had?.supports.has(gem) && !seen.has(key)) {
          const instead = left.find((one) => FAMILY.get(gem)?.includes(one)) ?? null
          seen.set(key, { gem, level, instead, why: null })
        }
      }
    }
    before = now
  }
  const gemOf = (key: string, gem: string): ActGem =>
    seen.get(key) ?? { gem, level: null, instead: null, why: null }
  // Only names of the game's own list go on: the file may have any words in their place.
  return [...before]
    .filter(([skill]) => officialGem(skill) !== null)
    .map(([skill, { supports }]) => ({
      ...gemOf(skill, skill),
      supports: [...supports]
        .filter((gem) => officialGem(gem) !== null)
        .map((gem) => gemOf(`${skill}\n${gem}`, gem))
    }))
}
