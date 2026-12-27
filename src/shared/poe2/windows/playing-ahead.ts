import { fields, listOf, oneOf, words, wordsOrNull } from './fields'

/** One way to get what will lack. */
export type PlayingWhere = {
  /** The piece, or the tree. */
  readonly place: string
  /** What the person wears there. */
  readonly name: string | null
  readonly line: string
  /** How much it solves, and what it takes away. */
  readonly gives: string
}

export type PlayingWays = {
  readonly rows: readonly PlayingWhere[]
  readonly note: string
  /** Not all of it was measured, and the person may ask for it again. */
  readonly again?: true
}

export const AHEAD_NEEDS = ['str', 'dex', 'int', 'spirit'] as const
/** The nearest thing the build will ask that the person does not have, in one line. */
export type PlayingAhead = {
  readonly what: (typeof AHEAD_NEEDS)[number]
  readonly line: string
  /** What asks for it. */
  readonly why: string | null
  /** Null until the person asks. */
  readonly where: 'calculating' | PlayingWays | null
}

/** What does not fit of Spirit, and what to do about it. */
export type PlayingSpirit = { readonly text: string; readonly sure: boolean }

const NAME = 80
const LINE = 200

function readWhere(raw: unknown): PlayingWhere {
  const from = fields(raw, 'where')
  return {
    place: words(from.place, NAME),
    name: wordsOrNull(from.name, NAME),
    line: words(from.line, LINE),
    gives: words(from.gives, LINE)
  }
}

function readWays(raw: unknown): PlayingWays {
  const { rows, note, again } = fields(raw, 'where')
  return {
    rows: listOf(rows, 4, readWhere),
    note: words(note, LINE),
    ...(again === true && { again: true })
  }
}

export function readAhead(raw: unknown): PlayingAhead | null {
  const from = fields(raw, 'ahead')
  const what = oneOf(AHEAD_NEEDS, from.what)
  return (
    what && {
      what,
      line: words(from.line, LINE),
      why: wordsOrNull(from.why, LINE),
      where: oneOf(['calculating'], from.where) ?? (from.where ? readWays(from.where) : null)
    }
  )
}

export function readSpirit(raw: unknown): PlayingSpirit {
  const from = fields(raw, 'spirit')
  return { text: words(from.text, LINE), sure: from.sure === true }
}
