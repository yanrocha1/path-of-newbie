import {
  CAMPAIGN,
  marksIn,
  NO_MARKS,
  type LevelingMarks,
  type LevelingPerson
} from '../../../shared/poe2/leveling'
import { bonusStep } from '../../../shared/poe2/leveling/leveling-saved'
import type { LiveState } from '../../../shared/poe2/live'
import { pileOf } from '../live/piece-piles'
import type { Played } from '../live/played'

/** The marks of a build: those of the last one who marked, as an older version of the app reads them, and
 *  apart those of each other character. */
export type MarksFile = LevelingMarks & {
  /** Missing in what comes from before each one had their own, or was marked with nobody known. */
  readonly whose?: string
  readonly others?: Readonly<Record<string, LevelingMarks>>
}
/** What the game tells of who asks. */
type Told = {
  readonly level: number | null
  readonly absent?: ReadonlySet<string> | readonly string[]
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

export const toldBy = ({
  campaign,
  character
}: Pick<LiveState, 'campaign' | 'character'>): Told => ({
  level: character?.level ?? null,
  absent: campaign?.absent ?? []
})

const byPerson = ({ whose, others, ...top }: MarksFile): Record<string, LevelingMarks> => ({
  ...others,
  [whose ?? LOOSE]: top
})

/** Whether marks with no name may be of this one: not with a bonus of levels ahead that the game says
 *  they never took. */
function mayBeOf(marks: LevelingMarks, { level, absent }: Pick<LevelingPerson, 'level'> & Told) {
  const lacks = new Set(absent)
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
