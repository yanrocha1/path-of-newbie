import type { Poe2Build } from '../../../shared/poe2/build'
import { classNameId } from '../../../shared/poe2/class-names'
import {
  doneSkill,
  doneStage,
  doneSupport,
  levelNews,
  type GemLevels,
  type LevelDone,
  type LevelNews
} from '../../../shared/poe2/live/level-news'
import { beginTogether } from '../../../shared/poe2/live/way-ahead'
import { gemLevelAt, gemUsableFrom } from '../build/planner-build'
import { gemKey, type PlannerGameData, type PlannerGem } from '../build/planner-game-data'
import type { PassivePoints } from './passive-points'
import type { RebuiltCharacter } from './rebuilt'
import { countNow, treePointsOf, type SaidCount } from './said-count'

/** How far the person went along with what the levels of a character changed. */
export type LevelSeen = {
  /** The last level with nothing left to do; null while the game told none. */
  readonly after: number | null
  /** What they already did of the levels after it. */
  readonly done: readonly string[]
  /** When it was last looked at: the level, the tree points, and how many of them these levels gave
   *  and are not spent. Null points are not known. */
  readonly level: number | null
  readonly count: number | null
  readonly unspent: number
}
export type LevelsSeen = Readonly<Record<string, LevelSeen>>

const isWhole = (value: unknown): boolean => Number.isInteger(value) && Number(value) >= 0
const isWholeOrNull = (value: unknown): boolean => value === null || isWhole(value)

export function isLevelSeen(raw: unknown): raw is LevelSeen {
  const { after, done, level, count, unspent } = (raw ?? {}) as Record<string, unknown>
  return (
    isWholeOrNull(after) &&
    isWholeOrNull(level) &&
    isWholeOrNull(count) &&
    isWhole(unspent) &&
    Array.isArray(done) &&
    done.every((one) => typeof one === 'string')
  )
}

export function gemLevelsOf(game: Pick<PlannerGameData, 'gems'>): GemLevels {
  const byName = new Map([...game.gems.values()].map((gem) => [gem.name, gem]))
  const known = (gem: { gemId: string; name: string }): PlannerGem | null =>
    game.gems.get(gemKey(gem.gemId)) ?? byName.get(gem.name) ?? null
  return {
    usableFrom: (gem) => {
      const found = known(gem)
      return found && gemUsableFrom(found)
    },
    mostAt: (gem, level) => {
      const found = known(gem)
      // One the game cuts from no gem has the level of what gives it.
      return found?.tier ? gemLevelAt(found, level) : null
    }
  }
}

/** What there is to know of the character now. */
type Now = { readonly level: number | null; readonly count: number | null }

function nowOf(
  character: RebuiltCharacter,
  points: PassivePoints,
  said: SaidCount | undefined
): Now {
  const { level, missing } = character
  const count = countNow(character, said, points)
  return {
    level,
    count: count ?? (missing === 'beginning' ? null : treePointsOf(character, points))
  }
}

function lookedAt(seen: LevelSeen, { level, count }: Now): LevelSeen {
  if (level === null) {
    return seen
  }
  // Heard of for the first time, or not the one it was thought to be: it begins here.
  if (seen.after === null || seen.level === null || level < seen.level) {
    return { after: level, done: [], level, count, unspent: 0 }
  }
  const unspent =
    count === null || seen.count === null
      ? 0
      : Math.max(0, seen.unspent + (level - seen.level) - Math.max(0, count - seen.count))
  return level === seen.level && count === seen.count ? seen : { ...seen, level, count, unspent }
}

const BEGINNING: LevelSeen = { after: 1, done: [], level: 1, count: 0, unspent: 0 }
const UNKNOWN: LevelSeen = { after: null, done: [], level: null, count: null, unspent: 0 }

/** With what the game told since then. `seen` is missing the first time the log is read: whatever
 *  happened before that is no news. A character that comes later, told from its first points, is
 *  followed from its first level. */
export function levelsLookedAt(
  seen: LevelsSeen | undefined,
  characters: readonly RebuiltCharacter[],
  points: PassivePoints,
  counts: Readonly<Record<string, SaidCount>> = {}
): LevelsSeen {
  const now = characters.map((character) => {
    const { key, missing } = character
    const first = seen && missing === null ? BEGINNING : UNKNOWN
    return [key, lookedAt(seen?.[key] ?? first, nowOf(character, points, counts[key]))] as const
  })
  return { ...seen, ...Object.fromEntries(now) }
}

/** Null when there is nothing the build and the game's data say. */
export function newsOf(
  seen: LevelSeen | undefined,
  { key, className }: Pick<RebuiltCharacter, 'key' | 'className'>,
  build: Poe2Build | null,
  gems: GemLevels
): LevelNews | null {
  if (!build || !seen || seen.after === null || seen.level === null) {
    return null
  }
  const { character } = build
  const ofBuild = classNameId(character.ascendancy) ?? classNameId(character.className)
  if (className !== null && ofBuild !== null && !beginTogether(className, ofBuild)) {
    return null
  }
  const { after, level, unspent, done } = seen
  return levelNews(build, gems, { of: key, after, level, point: unspent > 0, done })
}

/** With nothing left to do, the next news are only of the levels to come. */
export const levelSettled = (seen: LevelSeen, news: LevelNews | null): LevelSeen =>
  news === null && seen.level !== null && (seen.after !== seen.level || seen.unspent > 0)
    ? { ...seen, after: seen.level, done: [], unspent: 0 }
    : seen

/** With what the person did, only of what they had on the screen. */
export function withDone(seen: LevelSeen, news: LevelNews, did: LevelDone): LevelSeen {
  const skills = news.skills.filter(({ name }) => did.skills.includes(name))
  return {
    ...seen,
    unspent: did.point ? 0 : seen.unspent,
    done: [
      ...seen.done,
      ...(did.stage && news.stage !== null ? [doneStage(news.stage)] : []),
      ...skills.flatMap(({ name, isNew, supports }) => [
        ...(isNew ? [doneSkill(name)] : []),
        ...supports.map((support) => doneSupport(name, support.name))
      ])
    ]
  }
}
