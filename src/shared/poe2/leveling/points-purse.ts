import { ENDGAME_LEVEL } from './act-levels'
import { CAMPAIGN } from './campaign-table'

const WITH_POINTS = CAMPAIGN.rewards
  .flatMap(({ id, level, gives }) =>
    gives.points ? [{ id, level: level ?? Infinity, points: gives.points }] : []
  )
  .toSorted((a, b) => a.level - b.level)
const summed = (some: typeof WITH_POINTS): number => some.reduce((sum, one) => sum + one.points, 0)

/** What is known of each bonus of the campaign, by their ids in the table. In neither: nobody knows. */
export type BonusesKnown = {
  readonly told: ReadonlySet<string>
  readonly absent: ReadonlySet<string>
}

/** What the game shows, in any language, of points it does not write: a no said before it holds no more. */
export type PointClues = {
  /** By bonus: when they last went where it is and where they are since then, or that somebody nobody
   *  can name went there. */
  readonly been?: Readonly<Record<string, { readonly at: string; readonly isLost?: boolean }>>
  /** Where they are for the first time, with nothing done yet that anybody can know of. */
  readonly going?: readonly string[]
  /** When the points spent last went down against the levels. */
  readonly fell?: string
}

/** Only of the bonuses nobody told of. */
function cluesIn(unsaid: typeof WITH_POINTS, { been = {}, fell }: PointClues): readonly string[] {
  const visits = unsaid.flatMap(({ id }) => been[id] ?? [])
  const last = visits.map(({ at }) => at).reduce((one, at) => (at > one ? at : one), '')
  const lost = visits.filter(({ isLost }) => isLost).length
  return [
    ...(last ? [last] : []),
    ...(lost > 0 ? [`lost${lost}`] : []),
    ...(fell ? [`fell${fell.replace(/\D/g, '')}`] : [])
  ]
}

/** The fewest points of the campaign that explain those spent beyond the levels: a bonus gives all of its
 *  points at once. */
function provenOf(unsaid: typeof WITH_POINTS, beyond: number): number {
  let proven = 0
  for (const { points } of unsaid) {
    if (proven >= beyond) {
      break
    }
    proven += points
  }
  return proven
}

/** Many do a bonus this many levels after the table. */
const LEVELS_LATE = 4

/** Where the game shows when they go to each place, only these may still come to who already left it: a book
 *  kept in the bag, and what waits in the town of the endgame. By levels after the table. */
const STILL_TO_COME: Readonly<Record<string, readonly number[]>> = {
  'a1-pontos-1': [2, LEVELS_LATE],
  'a2-pontos-1': [2, LEVELS_LATE],
  'a3-pontos-1': [2, LEVELS_LATE],
  'a4-pontos-2': [2, LEVELS_LATE],
  'a5-pontos-2': [2, LEVELS_LATE],
  'a6-pontos-1': [2],
  'a6-pontos-2': [LEVELS_LATE]
}

/** Each bonus nobody told of may be a new point again some levels later. Without the log, at its level and
 *  for who does it late, and only during the campaign. */
function chancesBy(
  unsaid: typeof WITH_POINTS,
  level: number,
  { been }: PointClues
): readonly number[] {
  const sumOf = (chances: (id: string) => readonly number[]): number =>
    unsaid.reduce(
      (sum, one) => sum + chances(one.id).filter((late) => one.level + late <= level).length,
      0
    )
  return been !== undefined
    ? [sumOf((id) => STILL_TO_COME[id] ?? [])]
    : level >= ENDGAME_LEVEL
      ? []
      : [sumOf(() => [0, LEVELS_LATE])]
}

/** What the person has to spend. Points spent say how many bonuses were taken, and never which ones. */
export function purseOf(
  { told, absent }: BonusesKnown,
  level: number | null,
  spent: number,
  clues: PointClues = {}
) {
  const base = (level ?? 1) - 1 + summed(WITH_POINTS.filter(({ id }) => told.has(id)))
  const unsaid = WITH_POINTS.filter(({ id }) => !told.has(id) && !absent.has(id))
  const isDue = (one: { readonly level: number }): boolean => one.level <= (level ?? 0)
  // Some do it before the level of the table.
  const mayHave = unsaid.filter(
    (one) =>
      (isDue(one) || clues.been?.[one.id] !== undefined) && clues.going?.includes(one.id) !== true
  )
  const missing = WITH_POINTS.filter((one) => absent.has(one.id) && isDue(one))
  const sure = base + (level === null ? 0 : provenOf(unsaid, spent - base))
  return {
    /** Surely by now; for a level to come, with all the table gives until then. */
    by: (when: number): number =>
      when > (level ?? 0)
        ? Math.max(
            sure + when - (level ?? 0),
            when - 1 + summed(WITH_POINTS.filter((one) => told.has(one.id) || one.level <= when))
          )
        : sure,
    /** The most they may have, if they took each bonus nobody knows of. */
    most: Math.max(sure, base + summed(mayHave)),
    /** What the points spent and the marks say of the bonuses: the same while nothing new is known. */
    knows: [
      base - (level ?? 1) + 1,
      spent - (level ?? 1) + 1,
      ...chancesBy(unsaid, level ?? 1, clues),
      ...cluesIn(unsaid, clues)
    ].join('-'),
    /** With the bonuses that surely lack. */
    whole: sure + summed(missing),
    lacking: missing[0]?.id
  }
}

/** The bonuses still to take, for sure. A log that lacks a line is known by the points: more of them spent
 *  than the bonuses it shows can give, each of them once in both sets of weapons. */
export function absentFor(
  { told, absent }: BonusesKnown,
  level: number | null,
  spent: number
): ReadonlySet<string> {
  const most = summed(WITH_POINTS.filter(({ id }) => !absent.has(id) || told.has(id)))
  return level !== null && spent > level - 1 + 2 * most ? new Set() : absent
}

/** Whether there is surely a point to spend, by how many the tree shows. `unsaid`: points of the bonuses
 *  nobody knows of. */
export function hasSpare(level: number, told: number, spent: number, unsaid = 0): boolean {
  const beyond = spent - (level - 1) - told
  return beyond < 0 || (beyond % 2 === 1 && beyond < unsaid)
}

/** Whether the points spent prove that each bonus up to the level was taken, though nobody marked them. */
export function areProven(known: BonusesKnown, level: number | null, spent: number): boolean {
  const { told, absent } = known
  const due = WITH_POINTS.filter(
    (one) => one.level <= (level ?? 0) && !told.has(one.id) && !absent.has(one.id)
  )
  const base = (level ?? 1) - 1 + summed(WITH_POINTS.filter(({ id }) => told.has(id)))
  return provenOf(due, spent - base) === summed(due)
}

export const givesPoints = (id: string): boolean => WITH_POINTS.some((one) => one.id === id)

export const pointsUnsaid = ({ told, absent }: BonusesKnown): number =>
  summed(WITH_POINTS.filter(({ id }) => !told.has(id) && !absent.has(id)))
