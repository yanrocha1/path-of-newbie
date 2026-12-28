import type { Poe2Build } from '../../../shared/poe2/build'
import { mainGroupOf } from '../../../shared/poe2/build/main-gem'
import type { ToGameGem, ToGameSkill, ToGameWhy } from '../../../shared/poe2/to-game'
import { gemFor, gemUsableFrom } from '../build/planner-build'
import type { PlannerGameData, PlannerGem } from '../build/planner-game-data'
import { staysOf, type LevelledStage } from './stage-levels'

type FoundGem = {
  readonly gem: PlannerGem
  readonly level: number
  readonly quality: number
  readonly supports: Map<string, FoundGem>
}

/** The same gem twice in one stage is two entries. */
function addTo(gems: Map<string, FoundGem>, found: FoundGem): void {
  let copy = 1
  while (gems.has(`${found.gem.gameId}#${copy}`)) {
    copy += 1
  }
  gems.set(`${found.gem.gameId}#${copy}`, found)
}

export function gemsIn(
  build: Poe2Build,
  stages: readonly LevelledStage[],
  game: PlannerGameData
): {
  readonly at: readonly ReadonlyMap<string, FoundGem>[]
  readonly meta: readonly string[]
  readonly off: number
  /** Supports with no skill left to go under. */
  readonly alone: readonly string[]
  readonly unknown: number
} {
  const byName = new Map<string, PlannerGem | null>()
  for (const gem of game.gems.values()) {
    const name = gem.name.toLowerCase()
    const other = byName.get(name)
    // A name of two gems tells neither; the list has each one again under its older ids.
    byName.set(name, other === undefined || other?.gameId === gem.gameId ? gem : null)
  }
  const meta = new Set<string>()
  const off = new Set<string>()
  const unknown = new Set<string>()
  const alone = new Set<string>()
  const used = new Set<string>()
  const { activeSkillSetId, skills } = build.sets
  const main = mainGroupOf(build, activeSkillSetId)?.index
  const at = stages.map(({ selection }) => {
    const groups = skills.find(({ id }) => id === selection.skillSetId)?.groups ?? []
    const isMain = (index: number): boolean =>
      selection.skillSetId === activeSkillSetId && index === main
    const found = new Map<string, FoundGem>()
    // Whoever reads the file takes its first skill for the main one.
    for (const group of groups.toSorted(
      (a, b) => Number(isMain(b.index)) - Number(isMain(a.index))
    )) {
      const known = group.gems.flatMap(({ name, gemId, level, quality, enabled, isSupport }) => {
        const gem = gemFor(gemId, game) ?? byName.get(name.toLowerCase())
        if (!group.enabled || !enabled) {
          off.add(gem?.name ?? name)
          return []
        }
        if (!gem) {
          unknown.add(name)
          return []
        }
        if (gem.isMeta) {
          meta.add(gem.name)
          return []
        }
        return [{ isSupport, gem, level, quality, supports: new Map<string, FoundGem>() }]
      })
      const hasSkill = known.some(({ isSupport }) => !isSupport)
      known.forEach(({ gem }) => (hasSkill ? used : alone).add(gem.name))
      const supports = new Map<string, FoundGem>()
      known.filter(({ isSupport }) => isSupport).forEach((support) => addTo(supports, support))
      known
        .filter(({ isSupport }) => !isSupport)
        .forEach((skill) => addTo(found, { ...skill, supports }))
    }
    return found
  })
  return {
    at,
    meta: [...meta],
    off: [...off].filter((name) => !used.has(name)).length,
    alone: [...alone].filter((name) => !used.has(name)),
    unknown: unknown.size
  }
}

export function skillsOf(
  stages: readonly LevelledStage[],
  at: readonly ReadonlyMap<string, FoundGem>[],
  whyOf: (gem: string, skill: string | null, stage: LevelledStage) => ToGameWhy,
  saysLevel: boolean,
  savedSkillSet: string
): { skills: readonly ToGameSkill[]; gemIds: ReadonlyMap<string, string> } {
  const gemIds = new Map<string, string>()
  const same = (values: readonly (number | undefined)[]): number | null =>
    saysLevel && new Set(values).size === 1 ? (values[0] ?? null) : null
  // The saved stage's order wins: its first skill is the one the numbers are of.
  const isSaved = (index: number): number =>
    Number(stages[index]?.selection.skillSetId === savedSkillSet)
  const turns = stages.map((_, index) => index).toSorted((a, b) => isSaved(b) - isSaved(a) || b - a)
  const entries = (
    sets: readonly (ReadonlyMap<string, FoundGem> | undefined)[],
    inside: { key: string; skill: string } | null
  ): readonly (ToGameGem & { first: number; last: number; id: string })[] => {
    const whyIn = ({ gem }: FoundGem, index: number): ToGameWhy =>
      whyOf(gem.name, inside?.skill ?? null, stages[index]!)
    return [...new Set(turns.flatMap((index) => [...(sets[index]?.keys() ?? [])]))].flatMap((id) =>
      staysOf(stages, (index) => {
        const found = sets[index]?.get(id)
        // Other words for it make another entry.
        return found !== undefined && JSON.stringify(whyIn(found, index))
      }).map(({ from, to, first, last }) => {
        const there = sets.slice(first, last + 1).flatMap((set) => set?.get(id) ?? [])
        const { gem } = there[0]!
        const { name, gameId } = gem
        const key = `${inside ? `${inside.key}/` : 'gem:'}${id}@${from}`
        gemIds.set(key, gameId)
        return {
          key,
          id,
          name,
          // Before it can be used it would only be in the way.
          from: saysLevel ? Math.min(to, Math.max(from, gemUsableFrom(gem))) : from,
          to,
          first,
          last,
          level: same(there.map(({ level }) => level)),
          quality: same(there.map(({ quality }) => quality)),
          why: whyIn(there[0]!, first)
        }
      })
    )
  }
  const skills = entries(at, null).map(({ first, last, id, ...skill }) => {
    const supports = at.map((set, index) =>
      index < first || index > last ? undefined : set.get(id)?.supports
    )
    return {
      ...skill,
      supports: entries(supports, { key: skill.key, skill: skill.name }).map(
        ({ first: _first, last: _last, id: _id, ...support }) => support
      )
    }
  })
  return { skills, gemIds }
}
