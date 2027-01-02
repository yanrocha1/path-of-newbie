import {
  CAMPAIGN,
  marksIn,
  NO_MARKS,
  unwrittenIn,
  type LevelingMarks
} from '../../../shared/poe2/leveling'
import { bonusStep } from '../../../shared/poe2/leveling/leveling-saved'
import type { ToldOfPerson } from '../../../shared/poe2/leveling/person-rewards'
import { buildOf, type LiveOption } from '../../../shared/poe2/live'
import type { Poe2KeptBuild } from '../../../shared/poe2/build'
import { pileOf } from '../live/piece-piles'
import type { Played } from '../live/played'

/** The marks of a build: those of the last one who marked, as an older version of the app reads them, and
 *  apart those of each other character. */
export type MarksFile = LevelingMarks & {
  /** Missing in what comes from before each one had their own, or was marked with nobody known. */
  readonly whose?: string
  readonly others?: Readonly<Record<string, LevelingMarks>>
}
/** The other character of the same build with the highest level. */
export type Rival = { readonly whose: string; readonly level: number }
/** What the game tells of who asks. */
type Told = {
  readonly rival?: Rival | null
  readonly level: number | null
  readonly absent?: ReadonlySet<string> | readonly string[]
  /** Those of whom the whole log has no name: most logs never write one, so it proves nothing by itself. */
  readonly unwritten?: ReadonlySet<string> | readonly string[]
}

const LOOSE = ''

export function marksFileIn(raw: unknown): MarksFile | null {
  const marks = marksIn(raw)
  const { whose, others } = (raw ?? {}) as Record<string, unknown>
  if (!marks) {
    return null
  }
  const kept = Object.entries(typeof others === 'object' && others !== null ? others : {}).flatMap(
    ([key, one]) => {
      const read = marksIn(one)
      return read ? [[key, read] as const] : []
    }
  )
  return {
    ...marks,
    ...(typeof whose === 'string' && whose !== LOOSE && { whose }),
    ...(kept.length > 0 && { others: Object.fromEntries(kept) })
  }
}

/** Whose marks are asked: nobody's while it is not known who plays that build. */
export const whoseMarks = ({ who }: Pick<Played, 'who'>): string | null =>
  who.is === 'build' ? pileOf(who.character.id) : null

/** Of the build this character plays. */
export function rivalOf(
  character: string,
  build: string,
  all: readonly Poe2KeptBuild[],
  characters: readonly LiveOption[] = []
): Rival | null {
  const [first] = characters
    .flatMap((one) => {
      const who = one.id === character ? null : buildOf(one, all, characters)
      return who?.is === 'build' && who.build.id === build && one.level !== null
        ? [{ whose: pileOf(one.id), level: one.level }]
        : []
    })
    .toSorted((a, b) => b.level - a.level)
  return first ?? null
}

export const toldBy = (
  { campaign, character }: ToldOfPerson,
  rival: Rival | null = null
): Told => ({
  rival,
  level: character?.level ?? null,
  absent: campaign?.absent ?? [],
  unwritten: unwrittenIn(campaign)
})

const byPerson = ({ whose, others, ...top }: MarksFile): Record<string, LevelingMarks> => ({
  ...others,
  [whose ?? LOOSE]: top
})

const isBehind = ({ level, rival }: Told): boolean =>
  level !== null && !!rival && rival.level > level

/** Whether marks with no name may be of this one: not while the build has a character further on, nor
 *  with a bonus of levels ahead that the game never told of. */
function mayBeOf(marks: LevelingMarks, told: Told): boolean {
  const { level, absent = [], unwritten = [] } = told
  if (isBehind(told)) {
    return false
  }
  const lacks = new Set([...absent, ...unwritten])
  return !CAMPAIGN.rewards.some(
    (one) =>
      marks.steps[bonusStep(one.id)] === true &&
      lacks.has(one.id) &&
      (one.level ?? 0) > (level ?? Infinity)
  )
}

/** The marks of one character. With nobody known, those of the last one who marked. */
export function marksOfPerson(
  file: MarksFile | null,
  whose: string | null,
  told: Told
): LevelingMarks | null {
  if (!file) {
    return null
  }
  if (whose === null) {
    const { whose: _, others: __, ...top } = file
    return top
  }
  const all = byPerson(file)
  const loose = all[LOOSE]
  return all[whose] ?? (loose && mayBeOf(loose, told) ? loose : null)
}

/** The marks from before each one had their own get their name as soon as the app knows who plays, so that
 *  a character who gets further later does not take them. Null when there is nothing to name. */
export function withOwner(file: MarksFile | null, whose: string, told: Told): MarksFile | null {
  const all = file ? byPerson(file) : {}
  const { [LOOSE]: loose, ...named } = all
  if (!file || !loose || told.level === null) {
    return null
  }
  const isAhead = CAMPAIGN.rewards.some(
    ({ id, level }) => loose.steps[bonusStep(id)] === true && (level ?? 0) > told.level!
  )
  const owner = isBehind(told) ? told.rival!.whose : isAhead ? null : whose
  if (owner === null || named[owner]) {
    return null
  }
  return file.whose === undefined
    ? { ...file, whose: owner }
    : {
        ...file,
        others: Object.fromEntries(
          [...Object.entries(named), [owner, loose]].filter(([key]) => key !== file.whose)
        )
      }
}

/** The file after this character marked: what was with no name and may be theirs is theirs from now on. */
export function withMarksOf(
  file: MarksFile | null,
  whose: string | null,
  told: Told,
  alter: (marks: LevelingMarks) => LevelingMarks
): MarksFile {
  const before = marksOfPerson(file, whose, told)
  const next = alter(before ?? NO_MARKS)
  if (whose === null) {
    const { whose: last, others } = file ?? {}
    return { ...next, ...(last && { whose: last }), ...(others && { others }) }
  }
  const all = file ? byPerson(file) : {}
  const isTaken = all[whose] === undefined && before !== null
  const others = Object.fromEntries(
    Object.entries(all).filter(([key]) => key !== whose && !(isTaken && key === LOOSE))
  )
  return { ...next, whose, ...(Object.keys(others).length > 0 && { others }) }
}

/** The same change in the marks of each one. */
export const withEachMarks = (
  { whose, others, ...top }: MarksFile,
  alter: (marks: LevelingMarks) => LevelingMarks
): MarksFile => ({
  ...alter(top),
  ...(whose && { whose }),
  ...(others && {
    others: Object.fromEntries(Object.entries(others).map(([key, one]) => [key, alter(one)]))
  })
})
