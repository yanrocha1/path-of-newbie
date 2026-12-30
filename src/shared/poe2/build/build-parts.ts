import { levelForPoints } from '../live/level-points'
import type { Poe2BuildSource } from './build-types'
import { poolOf, type Poe2PlannerPlan } from './planner-plan'

/** What tells the level a phase of a guide begins at. */
export type PartLevelFrom = 'file' | 'name' | 'points' | 'person'

/** One phase of a guide inside a build. */
export type Poe2BuildPart = {
  readonly id: string
  /** The guide's own words: never told to the AI. */
  readonly name: string
  readonly level: number
  readonly by: PartLevelFrom
  /** Points of the tree it ends with. */
  readonly points: number
  /** False for one kept beside another of the same level, which the person chose instead. */
  readonly used: boolean
}

/** Up to which level a build goes. Not sure when only its points tell. */
export type PartReach = { readonly level: number; readonly isSure: boolean }

/** What a file says of itself, before anybody orders it. */
export type PartFacts = {
  readonly id: string
  readonly name: string
  /** The name of its file, without the ending. */
  readonly file: string
  /** The page whose button gave it; empty when it is not known. */
  readonly guide: string
  readonly className: string | null
  readonly ascendancy: string | null
  readonly points: number
  /** The first level by the levels written inside it. */
  readonly fileLevel: number | null
  readonly nameLevel: number | null
  /** The last level it says to be for; null when it goes on, or says nothing. */
  readonly lastLevel: number | null
}
export type OrderedPart<T extends PartFacts = PartFacts> = T & {
  readonly level: number
  readonly by: PartLevelFrom
  readonly isSure: boolean
}

export const MOST_PARTS = 10
export const LAST_LEVEL = 100
/** From here on a guide has little left to add. */
export const NEAR_THE_END = 85
/** Nobody changes to a phase to leave it right after. */
const SHORTEST = 4

/** A number after one of these words counts something else, as in "Acts 1-3" or "Tier 15+". */
const NOT_OF_LEVELS = /(?<!(?<!\p{L})(?:tiers?|acts?|atos?|patch|phases?|fases?|t)\.?\s*)/u.source
/** "Part 1-30" is of levels, and "Part 1-3" counts parts. */
const SHORTEST_SPAN_END = 10
const SPAN = new RegExp(
  `(?<![\\p{L}\\d.])${NOT_OF_LEVELS}(\\d{1,3})\\s*(?:-|–|to|a|até)\\s*(\\d{1,3})(?![\\d.])`,
  'iu'
)
const UNTIL =
  /(?<!\p{L})(?:up\s+to|to|until|till|até(?:\s+o)?)\s+(?:n[ií]vel|nv|level|lvl?)\.?\s*(\d{1,3})(?!\d)/iu
const LEVEL = /(?<!\p{L})(?:n[ií]vel|nv|levels?|lvl?)\.?\s*(\d{1,3})(?!\d)/iu
const ON = new RegExp(`(?<![\\p{L}\\d.–-]|[–-]\\s)${NOT_OF_LEVELS}(\\d{1,3})\\s*\\+`, 'iu')

const asLevel = (said: string | undefined): number | null => {
  const level = Number(said)
  return level >= 1 && level <= LAST_LEVEL ? level : null
}

/** The levels a name says, as in "Minions (level 22)", "1-20" or "Lv.55+". */
export function levelsInName(name: string): {
  readonly from: number | null
  readonly to: number | null
} {
  const [, first, last] = SPAN.exec(name) ?? []
  const [from, to] = [asLevel(first), asLevel(last)]
  if (from !== null && to !== null && from < to && to >= SHORTEST_SPAN_END) {
    return { from, to }
  }
  const until = asLevel(UNTIL.exec(name)?.[1])
  return until === null
    ? { from: asLevel((LEVEL.exec(name) ?? ON.exec(name))?.[1]), to: null }
    : { from: null, to: until }
}

const PRICE =
  /(?<!\p{L})(?:budget|cheap|low[ -]?cost|expensive|mirror|luxury|high[ -]?(?:end|budget)|min[ -]?max(?:ed)?|bis|barat[ao]|car[ao]|econ[oô]mic[ao])(?!\p{L})/giu
/** The name without its price: two that differ only in it are two ways of the same moment. */
const momentIn = (name: string): string =>
  name
    .toLowerCase()
    .replace(PRICE, ' ')
    .replace(/[^\p{L}\d]+/gu, ' ')
    .trim()

/** Two names of the same moment. Each author may write the build's own name before it, as in "Some Build
 *  - Campaign"; an ending with no word in it, as "v2", tells nothing. */
function isSameMoment({ name: one }: PartFacts, { name: other }: PartFacts): boolean {
  const ending = (name: string): string => momentIn(name.split(/\s[-–—|]\s/).at(-1) ?? '')
  const isWord = /\p{L}{3}/u.test(ending(one))
  return (
    (momentIn(one) !== '' && momentIn(one) === momentIn(other)) ||
    (isWord && ending(one) === ending(other))
  )
}

/** Files of a guide may all have the guide's own name inside: then the names of the files tell them
 *  apart. */
export function withOwnNames<T extends Pick<PartFacts, 'name' | 'file'>>(
  parts: readonly T[]
): readonly T[] {
  const isShared = ({ name }: T): boolean => parts.filter((one) => one.name === name).length > 1
  return parts.map((part) => (isShared(part) && part.file ? { ...part, name: part.file } : part))
}

/** The name in the address of a guide, as "Minion Lich"; empty when it has none. */
export function titleOfGuide(guide: string): string {
  const last = guide.split('/').slice(1).at(-1) ?? ''
  const words = last.split(/[-_]+/).filter((word) => !/^(?:build|guide|poe2?|\d+)?$/i.test(word))
  return /^[a-z]+(?: [a-z]+)*$/i.test(words.join(' '))
    ? words
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ')
        .slice(0, 60)
    : ''
}

type Said = { level: number; by: PartLevelFrom; isSure: boolean }

function saidBy({ fileLevel, nameLevel }: PartFacts): Said | null {
  // Many files write the whole way from level 1, also those of the end.
  const isWholeWay = fileLevel === 1 && (nameLevel ?? 1) > 1
  return fileLevel !== null && !isWholeWay
    ? { level: fileLevel, by: 'file', isSure: true }
    : nameLevel !== null
      ? { level: nameLevel, by: 'name', isSure: !isWholeWay }
      : null
}

/** The phases in the order they are played, each with the level it begins at: what its file says, else
 *  its name, else its points. The last is a guess, and says so. */
export function orderParts<T extends PartFacts>(parts: readonly T[]): readonly OrderedPart<T>[] {
  const byPoints = parts.toSorted((a, b) => a.points - b.points)
  const known = new Map<T, Said>()
  for (const part of byPoints) {
    const said = saidBy(part)
    // Only one of them can be the beginning.
    const isAnother =
      said?.by === 'file' &&
      said.level === 1 &&
      [...known].some(([one, { level }]) => level === 1 && !isSameMoment(one, part))
    if (said && !isAnother) {
      known.set(part, said)
    }
  }
  for (const part of byPoints) {
    if (known.has(part)) {
      continue
    }
    const twin = [...known].find(([one]) => isSameMoment(one, part))
    if (twin) {
      known.set(part, { ...twin[1], by: 'points', isSure: false })
      continue
    }
    const before = [...known].filter(([one]) => one.points < part.points)
    const after = [...known].filter(([one, { isSure }]) => isSure && one.points > part.points)
    const whole = Math.max(0, ...before.map(([one]) => levelForPoints(one.points)))
    const last = Math.max(0, ...before.map(([, { level }]) => level))
    const next = Math.min(LAST_LEVEL + 1, ...after.map(([, { level }]) => level))
    const level = before.length === 0 ? 1 : Math.min(Math.max(whole, last + 1), next - 1)
    known.set(part, {
      level: Math.min(LAST_LEVEL, Math.max(1, level)),
      by: 'points',
      isSure: parts.length === 1
    })
  }
  return byPoints
    .map((part) => ({ ...part, ...known.get(part)! }))
    .toSorted((a, b) => a.level - b.level)
}

/** The phases that begin together: only the person can say which one they want. */
export function sameLevelParts<T extends { readonly level: number }>(
  parts: readonly T[]
): readonly (readonly T[])[] {
  const byLevel = new Map<number, T[]>()
  for (const part of parts) {
    byLevel.set(part.level, [...(byLevel.get(part.level) ?? []), part])
  }
  return [...byLevel.values()].filter((all) => all.length > 1)
}

/** How far a build whose last phase is this one goes; null when it goes to the end. */
export function reachOf({
  level,
  points,
  lastLevel
}: {
  readonly level: number
  readonly points: number
  readonly lastLevel: number | null
}): PartReach | null {
  if (lastLevel !== null) {
    return lastLevel >= NEAR_THE_END ? null : { level: lastLevel, isSure: true }
  }
  const guessed = Math.max(levelForPoints(points), level + SHORTEST)
  return points === 0 || guessed >= NEAR_THE_END ? null : { level: guessed, isSure: false }
}

function reachOfPlan({ points }: Poe2PlannerPlan, name: string): PartReach | null {
  const last = Math.max(0, ...points.map(({ to }) => to))
  const atTheEnd = points.filter(({ to }) => to === last)
  const inPool = (pool: string): number =>
    new Set(atTheEnd.filter((one) => poolOf(one) === pool).map(({ node }) => node)).size
  return reachOf({
    level: 1,
    points: inPool('tree') + Math.max(inPool('weapon-1'), inPool('weapon-2')),
    lastLevel: last > 0 && last < LAST_LEVEL ? last : levelsInName(name).to
  })
}

/** How far a build goes, also one saved before phases were kept. Null: to the end, or no guide's. */
export const reachOfSource = (source: Poe2BuildSource): PartReach | null =>
  source.kind !== 'planner'
    ? null
    : source.reach === undefined
      ? reachOfPlan(source.plan, source.fileName)
      : source.reach

/** Whether two files are phases of one guide. A class or a guide that differs is a no; what nothing
 *  tells is for the person to say. */
function kinship(one: PartFacts, other: PartFacts): 'same' | 'other' | 'unsure' {
  const differ = (a: string | null, b: string | null): boolean => Boolean(a && b && a !== b)
  if (differ(one.className, other.className) || differ(one.guide, other.guide)) {
    return 'other'
  }
  return one.guide && one.guide === other.guide && !differ(one.ascendancy, other.ascendancy)
    ? 'same'
    : 'unsure'
}

/** The files by the build they may be of. `isSure` is false when only the person can tell that those
 *  of a group go together. */
export function groupParts<T extends PartFacts>(
  parts: readonly T[]
): { readonly groups: readonly (readonly T[])[]; readonly isSure: boolean } {
  const groups: T[][] = []
  for (const part of parts) {
    const group = groups.find((all) => all.every((one) => kinship(one, part) !== 'other'))
    if (group) {
      group.push(part)
    } else {
      groups.push([part])
    }
  }
  const isSure = groups.every((all) =>
    all.every((one, at) => all.slice(at + 1).every((other) => kinship(one, other) === 'same'))
  )
  return { groups, isSure }
}
