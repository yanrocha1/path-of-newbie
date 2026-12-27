import { fields, listOf, oneOf, wholeOrNull, words, wordsOrNull } from './fields'

export const LEVEL_LINES = ['point', 'skill', 'support', 'stage'] as const

/** One thing the build asks for since the last level the person marked as done. */
export type PlayingLevelLine = {
  readonly is: (typeof LEVEL_LINES)[number]
  readonly name: string
  /** The skill it is of, in English, as the picture and the mark of done go by. */
  readonly skill: string | null
  /** The gem to draw, in English. */
  readonly gem: string | null
  /** Above the name, and under it. */
  readonly label: string
  readonly detail: string | null
}

export type PlayingLevelNews = {
  readonly of: string
  readonly level: number
  readonly title: string
  /** The most important first, and never more than three. */
  readonly lines: readonly PlayingLevelLine[]
  /** How many wait for these to be done. */
  readonly more: number
}

export const MOST_LEVEL_LINES = 3
const NAME = 80
const LINE = 200

function readLevelLine(raw: unknown): PlayingLevelLine | null {
  const from = fields(raw, 'line')
  const is = oneOf(LEVEL_LINES, from.is)
  return (
    is && {
      is,
      name: words(from.name, LINE),
      skill: wordsOrNull(from.skill, NAME),
      gem: wordsOrNull(from.gem, NAME),
      label: words(from.label, LINE),
      detail: wordsOrNull(from.detail, LINE)
    }
  )
}

/** Rebuilt field by field, as the rest of the panel. */
export function readLevelNews(raw: unknown): PlayingLevelNews | null {
  const from = fields(raw, 'level')
  const level = wholeOrNull(from.level, 100) ?? 0
  const lines = listOf(from.lines, MOST_LEVEL_LINES, readLevelLine)
  return level > 0 && lines.length > 0
    ? {
        of: words(from.of, NAME),
        level,
        title: words(from.title, NAME),
        lines,
        more: Math.max(0, wholeOrNull(from.more, 200) ?? 0)
      }
    : null
}
