import type { Poe2Build, Poe2PlannedGem, Poe2SkillGroup } from '../build'
import gemFamilies from '../build/gem-levels.json'
import { leadOf, mainGemOf, saidMains } from '../build/main-gem'
import { phaseAtLevel, phasesOf, saidSkillSet, type BuildPhase } from '../build/phases'
import { withTrials } from './ascendancy-gems'

/** What the game's own list of gems says of each: null is what it does not say. */
export type GemLevels = {
  /** The first character level that can use the gem at all. */
  readonly usableFrom: (gem: { gemId: string; name: string }) => number | null
  /** The highest level of the gem that a character of this level can use. */
  readonly mostAt: (gem: { gemId: string; name: string }, level: number) => number | null
}

export type NewSupport = {
  readonly name: string
  /** The same support at another level, which left this skill. */
  readonly instead: string | null
}

export type NewsOfSkill = {
  readonly name: string
  /** The skill itself comes in now, and not only some of its supports. */
  readonly isNew: boolean
  /** For a skill that comes in: up to which level the character can already use it. */
  readonly level: number | null
  readonly supports: readonly NewSupport[]
}

/** What the build asks at this level and did not ask at the last one the person marked as done. */
export type LevelNews = {
  /** The character it is of. */
  readonly of: string
  readonly level: number
  /** The last level with nothing left to do. */
  readonly after: number
  /** A point of these levels is not spent yet, by what the game told. */
  readonly point: boolean
  /** The main skill first. */
  readonly skills: readonly NewsOfSkill[]
  /** The key of the stage of the build that began. */
  readonly stage: string | null
}

/** What the person marks as done: only what was on their screen, at the level it was of. */
export type LevelDone = {
  readonly of: string
  readonly level: number
  readonly point: boolean
  readonly stage: boolean
  /** By the names of the skills. */
  readonly skills: readonly string[]
}

export type Asked = { readonly gemId: string; readonly supports: ReadonlySet<string> }
export type AskedAt = {
  readonly stage: string | null
  /** In the order to show them. */
  readonly skills: ReadonlyMap<string, Asked>
}

const NOTHING: AskedAt = { stage: null, skills: new Map() }

/** The stage begun by this level. Below the first one the build says nothing yet. */
function begunAt(phases: readonly BuildPhase[], level: number): BuildPhase | null {
  const phase = phaseAtLevel(phases, level)
  return phase && (phase.level ?? 0) <= level ? phase : null
}

/** The groups the build says for this level. When a stage does not say its gems, those of the one
 *  before are still there; a file whose stages have no levels says nothing. */
function groupsAt(
  build: Poe2Build,
  phases: readonly BuildPhase[],
  level: number
): readonly Poe2SkillGroup[] {
  const { skills, activeSkillSetId } = build.sets
  const said =
    phases.length === 0
      ? activeSkillSetId
      : phases
          .filter((phase) => phase.level !== null && phase.level <= level)
          .map((phase) => saidSkillSet(build, phase))
          .findLast((id) => id !== null)
  return skills.find(({ id }) => id === said)?.groups ?? []
}

type PlannedAt = {
  readonly isKept: (skill: string, support: string | null) => boolean
  /** Gems of this very level that the stage no longer has at its end. */
  readonly also: readonly Poe2PlannedGem[]
}

/** A file of the game's planner says the levels of each gem, while its stages hold only what there is
 *  at their end. A gem somebody changed here since then goes by the stage. */
function plannedAt({ source, sets }: Poe2Build, level: number): PlannedAt {
  const spans = source.kind === 'planner' ? source.plan.gems : undefined
  if (!spans) {
    return { isKept: () => true, also: [] }
  }
  const has = ({ from, to }: Poe2PlannedGem, at: number): boolean => from <= at && at <= to
  const own = spans.filter(({ skill }) => skill === undefined)
  // Where the file has no skill at all, what it had last is still there.
  const before = own.filter(({ to }) => to < level).map(({ to }) => to)
  const isHole = before.length > 0 && !own.some((span) => has(span, level))
  const held = isHole ? Math.max(...before) : level
  const keyOf = (skill: string, support: string | null): string =>
    support === null ? skill : `${skill}\n${support}`
  const spanKey = ({ name, skill }: Poe2PlannedGem): string =>
    skill === undefined ? name : keyOf(skill, name)
  const planned = new Set(spans.map(spanKey))
  const now = spans.filter((span) => has(span, held))
  const nowKeys = new Set(now.map(spanKey))
  const inBuild = new Set(
    sets.skills.flatMap(({ groups }) =>
      groups.flatMap(({ activeGems, supportGems }) =>
        activeGems.flatMap(({ name }) => [
          name,
          ...supportGems.map((support) => keyOf(name, support.name))
        ])
      )
    )
  )
  return {
    isKept: (skill, support) => {
      const key = keyOf(skill, support)
      return !planned.has(key) || nowKeys.has(key)
    },
    also: now.filter((span) => inBuild.has(spanKey(span)))
  }
}

/** The skills the build asks at a level, the main one first. */
export function askedAt(
  build: Poe2Build,
  level: number,
  gems: GemLevels,
  phases = phasesOf(build)
): AskedAt {
  const stage = begunAt(phases, level)?.key ?? null
  const { isKept, also } = plannedAt(build, level)
  const found = new Map<string, { gemId: string; supports: Set<string> }>()
  const isUsable = (gem: { name: string; gemId: string }): boolean =>
    (gems.usableFrom(gem) ?? 0) <= level
  const add = (gem: { name: string; gemId: string }): Set<string> | null => {
    if (!isUsable(gem)) {
      return null
    }
    const known = found.get(gem.name) ?? { gemId: gem.gemId, supports: new Set<string>() }
    found.set(gem.name, known)
    return known.supports
  }
  for (const { enabled, activeGems, supportGems, mainActiveSkill } of groupsAt(
    build,
    phases,
    level
  )) {
    const main = activeGems[mainActiveSkill - 1] ?? activeGems[0]
    for (const gem of enabled ? activeGems : []) {
      const supports = gem.enabled && isKept(gem.name, null) ? add(gem) : null
      if (gem === main) {
        supportGems
          .filter((one) => one.enabled && isKept(gem.name, one.name) && isUsable(one))
          .forEach(({ name }) => supports?.add(name))
      }
    }
  }
  const idOf = (name: string): string =>
    build.sets.skills
      .flatMap(({ groups }) => groups.flatMap(({ activeGems }) => activeGems))
      .find((gem) => gem.name === name)?.gemId ?? ''
  for (const { name, skill } of also) {
    if (skill === undefined) {
      add({ name, gemId: idOf(name) })
    }
  }
  for (const { name, skill } of also) {
    if (skill !== undefined && isUsable({ name, gemId: '' })) {
      found.get(skill)?.supports.add(name)
    }
  }
  const main =
    saidMains(build, found.keys())[0] ??
    [...found.keys()].find((name) => name === mainGemOf(build)) ??
    [...found].toSorted(
      ([one, a], [other, b]) => leadOf(other) - leadOf(one) || b.supports.size - a.supports.size
    )[0]?.[0]
  return {
    stage,
    skills: new Map([...found].toSorted(([a], [b]) => Number(b === main) - Number(a === main)))
  }
}

/** The levels of one support, each a gem of its own. */
export const FAMILY: ReadonlyMap<string, readonly string[]> = new Map(
  gemFamilies.flatMap((names) => names.map((name) => [name, names] as const))
)

export const doneStage = (key: string): string => `stage\n${key}`
export const doneSkill = (skill: string): string => `gem\n${skill}`
export const doneSupport = (skill: string, support: string): string => `gem\n${skill}\n${support}`

/** Made only of what the build says: null while it asks for nothing else between the two levels. */
export function levelNews(
  build: Poe2Build,
  known: GemLevels,
  {
    of,
    after,
    level,
    point,
    done
  }: Pick<LevelNews, 'of' | 'after' | 'level' | 'point'> & { readonly done: readonly string[] }
): LevelNews | null {
  const gems = withTrials(build, known)
  const [had, has] =
    after < level ? [askedAt(build, after, gems), askedAt(build, level, gems)] : [NOTHING, NOTHING]
  const isDone = new Set(done)
  const skills = [...has.skills].flatMap(([name, { gemId, supports }]): NewsOfSkill[] => {
    const before = had.skills.get(name)
    const isNew = !before && !isDone.has(doneSkill(name))
    const left = [...(before?.supports ?? [])].filter((one) => !supports.has(one))
    const came = [...supports]
      .filter((one) => !before?.supports.has(one) && !isDone.has(doneSupport(name, one)))
      .map((one) => ({
        name: one,
        instead: left.find((other) => FAMILY.get(one)?.includes(other)) ?? null
      }))
    return isNew || came.length > 0
      ? [{ name, isNew, level: isNew ? gems.mostAt({ gemId, name }, level) : null, supports: came }]
      : []
  })
  const stage =
    has.stage !== null && has.stage !== had.stage && !isDone.has(doneStage(has.stage))
      ? has.stage
      : null
  return point || skills.length > 0 || stage !== null
    ? { of, level, after, point, skills, stage }
    : null
}

const LONGEST = 200
const MOST_SKILLS = 60
const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= LONGEST

/** Rebuilt field by field; null when it is none. */
export function readLevelDone(raw: unknown): LevelDone | null {
  const { of, level, point, stage, skills } = (raw ?? {}) as Record<string, unknown>
  return isText(of) &&
    Number.isInteger(level) &&
    Number(level) > 0 &&
    Number(level) <= 100 &&
    typeof point === 'boolean' &&
    typeof stage === 'boolean' &&
    Array.isArray(skills) &&
    skills.length <= MOST_SKILLS &&
    skills.every(isText)
    ? { of, level: Number(level), point, stage, skills: [...skills] }
    : null
}
