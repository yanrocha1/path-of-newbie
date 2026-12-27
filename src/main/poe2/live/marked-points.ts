import type { PassivePoints } from './passive-points'
import type { Rebuilt, RebuiltCharacter } from './rebuilt'
import { treePointsOf } from './said-count'

/** A point the person marked as taken, or as not taken, with a click. */
export type PointMark = {
  readonly id: number
  readonly taken: boolean
  /** How many lines the log had of this point for this character. With one more, the game spoke after
   *  the person did, and its word is the one that counts: by order, for the two clocks differ. */
  readonly heard: number
}

/** By character, the oldest first. */
export type PointMarks = Readonly<Record<string, readonly PointMark[]>>

export const MOST_MARKS = 400

export function isMarkList(raw: unknown): raw is readonly PointMark[] {
  return (
    Array.isArray(raw) &&
    raw.length <= MOST_MARKS &&
    raw.every(
      (one: Partial<PointMark> | null) =>
        Number.isInteger(one?.id) && typeof one?.taken === 'boolean' && Number.isInteger(one.heard)
    )
  )
}

type Told = Pick<RebuiltCharacter, 'moves'>
const linesOf = ({ moves }: Told, id: number): Told['moves'] => moves.filter((one) => one.id === id)

/** Without the marks the game spoke after, or already says the same as. */
export function settledMarks(
  marks: readonly PointMark[],
  read: RebuiltCharacter
): readonly PointMark[] {
  const has = new Set(read.taken)
  const kept = marks.flatMap((mark) => {
    const lines = linesOf(read, mark.id)
    const since = lines.slice(mark.heard)
    const isSame = has.has(mark.id) === mark.taken
    // Given back in one set of weapons, the log may still have it in the other: the person has not.
    const isOver = mark.taken
      ? isSame || since.length > 0
      : since.some(({ taken }) => taken) || (isSame && since.length > 0)
    // Fewer lines than before: some were found to be of another character.
    return isOver ? [] : [lines.length < mark.heard ? { ...mark, heard: lines.length } : mark]
  })
  return kept.length === marks.length && kept.every((one, at) => one === marks[at]) ? marks : kept
}

const isInTree = (points: PassivePoints, id: number): boolean =>
  treePointsOf({ taken: [id] }, points) > 0

/** The character with what the person marked on top of what the log tells. */
function markedAs(
  read: RebuiltCharacter,
  marks: readonly PointMark[],
  points: PassivePoints
): RebuiltCharacter {
  const settled = settledMarks(marks, read)
  // Nobody has two: the one the game told of is the right one, and then the last one marked.
  const ascendancy = [
    ...read.taken,
    ...settled.flatMap((mark) => (mark.taken ? [mark.id] : [])).toReversed()
  ]
    .map((id) => points.byId.get(id)?.ascendancy)
    .find((id) => id !== null && id !== undefined)
  const real = settled.filter(({ id }) => {
    const point = points.byId.get(id)
    return point && (!point.ascendancy || !ascendancy || point.ascendancy === ascendancy)
  })
  if (real.length === 0) {
    return read
  }
  const taken = real.filter((mark) => mark.taken).map(({ id }) => id)
  const dropped = real
    .filter((mark) => !mark.taken)
    .map(({ id }) => id)
    .toReversed()
  const out = new Set(dropped)
  const isTaken = new Set(taken)
  return {
    ...read,
    taken: [...new Set([...read.taken.filter((id) => !out.has(id)), ...taken])],
    gone: [...new Set([...read.gone.filter((id) => !isTaken.has(id)), ...dropped])],
    marked: { taken, dropped, read: treePointsOf(read, points) }
  }
}

export function withMarks(
  read: Rebuilt,
  marks: PointMarks | undefined,
  points: PassivePoints
): Rebuilt {
  return marks
    ? {
        ...read,
        characters: read.characters.map((one) =>
          marks[one.key]?.length ? markedAs(one, marks[one.key] ?? [], points) : one
        )
      }
    : read
}

/** Those of characters the log no longer tells of are kept: it may be read again. */
export function allSettled(marks: PointMarks, { characters }: Rebuilt): PointMarks {
  const byKey = new Map(characters.map((one) => [one.key, one]))
  return Object.fromEntries(
    Object.entries(marks).flatMap(([key, mine]) => {
      const read = byKey.get(key)
      const kept = read ? settledMarks(mine, read) : mine
      return kept.length > 0 ? [[key, kept]] : []
    })
  )
}

/** With one click of the person. */
export function clicked(
  marks: readonly PointMark[],
  read: RebuiltCharacter,
  click: { readonly taken: boolean; readonly points: readonly number[] }
): readonly PointMark[] {
  const { taken, points } = click
  const ids = new Set(points)
  const has = new Set(read.taken)
  const others = settledMarks(marks, read).filter(({ id }) => !ids.has(id))
  const added = [...ids]
    .filter((id) => !taken || !has.has(id))
    .map((id): PointMark => ({ id, taken, heard: linesOf(read, id).length }))
  return [...others, ...added].slice(-MOST_MARKS)
}

/** The marks that fit in a number of tree points the person typed: the last ones go first. */
export function marksWithin(
  marks: readonly PointMark[],
  most: number,
  /** What they make now, with the game's. */
  taken: readonly number[],
  points: PassivePoints
): readonly PointMark[] {
  const left = new Set(taken)
  return marks
    .toReversed()
    .filter(({ id, taken }) => {
      const goes =
        taken && isInTree(points, id) && treePointsOf({ taken: [...left] }, points) > most
      if (goes) {
        left.delete(id)
      }
      return !goes
    })
    .toReversed()
}
