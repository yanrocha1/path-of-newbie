import { officialGem } from '../build/game-names'
import { leadOf } from '../build/main-gem'
import { FAMILY, type AskedAt } from '../live/level-news'
import { span } from './act-levels'
import type { ActGem, ActSkill } from './guide-acts'
import type { LevelingActId } from './leveling-types'

type Skills = AskedAt['skills']

type Swap = { readonly left: string; readonly came: string }
export type InUseAt = { readonly skills: Skills; readonly swap: Swap | null }

const mainOf = (skills: Skills): string | undefined => skills.keys().next().value
/** With as many supports as another, only the order tells which one is the main. */
function isClearMain(skills: Skills, name: string, main: string | undefined): boolean {
  const most = (one: string): number => skills.get(one)?.supports.size ?? 0
  return (
    name === main ||
    [...skills.keys()].every(
      (one) => one === name || leadOf(one) < leadOf(name) || most(one) < most(name)
    )
  )
}

/** One skill for another, by all that a phase has and not by what its first level can use. */
function swapOf(before: Skills, whole: Skills, main: string | undefined): Swap | null {
  const left = [...before.keys()].filter((skill) => !whole.has(skill))
  const came = [...whole.keys()].filter((skill) => !before.has(skill))
  const [oldMain, newMain] = [mainOf(before), mainOf(whole)]
  if (oldMain && newMain && left.includes(oldMain) && came.includes(newMain)) {
    const isSure =
      (left.length === 1 || isClearMain(before, oldMain, main)) &&
      (came.length === 1 || isClearMain(whole, newMain, main))
    return isSure ? { left: oldMain, came: newMain } : null
  }
  const [one, other] = [left[0], came[0]]
  const isOnly = left.length === 1 && came.length === 1 && one !== oldMain && other !== newMain
  return isOnly && one && other ? { left: one, came: other } : null
}

/** What is in use at each level. The skill that leaves stays until the one in its place can be used. */
export function skillsByLevel(asked: {
  readonly first: number
  readonly last: number
  /** What the game lets one use, and all the guide has at that level. */
  readonly at: (level: number) => AskedAt
  readonly wholeAt: (level: number) => AskedAt
  /** The last level of the phase this one is in. */
  readonly endOf: (level: number) => number
  readonly main: string | undefined
}): ReadonlyMap<number, InUseAt> {
  const { first, last, at, wholeAt, endOf, main } = asked
  const byLevel = new Map<number, InUseAt>()
  let before: Skills = new Map()
  let whole: Skills = new Map()
  let swap: Swap | null = null
  let held: { readonly skill: string; readonly until: readonly string[] } | null = null
  for (let level = first; level <= last; level += 1) {
    const [now, all] = [at(level).skills, wholeAt(level).skills]
    if (all.size !== whole.size || [...all.keys()].some((skill) => !whole.has(skill))) {
      whole = all
      const known = before
      const isMore = [...wholeAt(endOf(level)).skills.keys()].some(
        (skill) => !all.has(skill) && !known.has(skill)
      )
      // The guide itself brings another skill later in this phase: it may be the one.
      swap = isMore ? null : swapOf(before, all, main)
      const [oldMain, newMain] = [mainOf(before), mainOf(all)]
      const isMainLeaving = !isMore && oldMain !== undefined && !all.has(oldMain)
      const came = [...all.keys()].filter((skill) => !known.has(skill))
      held = swap
        ? { skill: swap.left, until: [swap.came] }
        : isMainLeaving && newMain
          ? { skill: oldMain, until: came.length > 0 ? came : [newMain] }
          : null
    }
    const stays = held && held.until.some((skill) => !now.has(skill)) ? held.skill : null
    const old = stays === null ? undefined : before.get(stays)
    const isFirst = stays === mainOf(before)
    const skills: Skills =
      stays !== null && old
        ? new Map(isFirst ? [[stays, old], ...now] : [...now, [stays, old]])
        : now
    byLevel.set(level, { skills, swap })
    before = skills
  }
  return byLevel
}

/** What the skills of an act are at its end, each with the level it comes in and what it takes the
 *  place of. Null where the guide says nothing. */
export function skillsIn(
  act: LevelingActId,
  first: number,
  last: number,
  inUse: ReadonlyMap<number, InUseAt>
): readonly ActSkill[] | null {
  const { from, end } = span(act)
  if (first > end || from > last) {
    return null
  }
  const begin = Math.max(from, first)
  const stop = Math.min(end, last)
  const seen = new Map<string, ActGem>()
  let before: Skills = inUse.get(begin - 1)?.skills ?? new Map()
  for (let level = begin; level <= stop; level += 1) {
    const { skills: now, swap } = inUse.get(level)!
    for (const [skill, { supports }] of now) {
      const had = before.get(skill)
      if (!had && !seen.has(skill)) {
        const isSwap = swap?.came === skill && officialGem(swap.left) !== null
        const instead = isSwap ? swap.left : null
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
