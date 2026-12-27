import { HEADER_NAMES, headerOf, WAYSTONE_HEADER, type HeaderName } from '../trade/waystone-header'
import { WAYSTONE_FIELDS, type AskedNumbers } from './asked-numbers'
import type { NamesInEnglish } from './names-in-english'
import type { AskedLine } from './stat-texts'

type Range = { readonly min?: number; readonly max?: number }
type Asked = {
  readonly filters: Readonly<Partial<Record<HeaderName, Range>>>
  /** Those that are lines indeed. */
  readonly lines: readonly AskedLine[]
  readonly wrong: readonly string[]
}

const said = (name: HeaderName): string =>
  `a waystone shows its ${WAYSTONE_HEADER[name].label} above its lines`

/** The numbers a waystone shows above its lines, also when they were asked for as lines. */
export function askedOfWaystone(
  asked: {
    readonly numbers: AskedNumbers
    readonly lines: readonly AskedLine[]
    readonly unwanted: readonly AskedLine[]
  },
  inEnglish: NamesInEnglish | null
): Asked {
  const wrong: string[] = []
  const lines: AskedLine[] = []
  const filters = new Map<HeaderName, Range>(
    HEADER_NAMES.flatMap((name) => {
      const min = asked.numbers[WAYSTONE_HEADER[name].field]
      return min === undefined ? [] : [[name, { min }]]
    })
  )
  const read = (line: string): ReturnType<typeof headerOf> =>
    [line, ...(inEnglish?.lines(line) ?? [])].map(headerOf).find(Boolean) ?? null

  for (const one of asked.lines) {
    const found = read(one.line)
    if (!found) {
      lines.push(one)
      continue
    }
    const { name, value, isLess } = found
    const { field } = WAYSTONE_HEADER[name]
    if (isLess) {
      wrong.push(
        `"${one.line}": ${said(name)}, and only the least of it can be asked, in "${field}".`
      )
      continue
    }
    const before = filters.get(name)
    // Without a number, any waystone that has it.
    const least = one.min ?? (one.max === undefined ? (value ?? 1) : undefined)
    const min = Math.max(before?.min ?? -Infinity, least ?? -Infinity)
    const max = Math.min(before?.max ?? Infinity, one.max ?? Infinity)
    if (min > max) {
      wrong.push(`"${field}" is above the most that "${one.line}" asks for.`)
    }
    filters.set(name, {
      ...(Number.isFinite(min) && { min }),
      ...(Number.isFinite(max) && { max })
    })
  }
  for (const { line } of asked.unwanted) {
    const found = read(line)
    if (found) {
      wrong.push(
        `"${line}" cannot go in "without": ${said(found.name)}. Leave it out and look at it in each.`
      )
    }
  }
  return { filters: Object.fromEntries(filters), lines, wrong }
}

/** Of another piece the same numbers are lines, or are not there. */
export const onlyOfWaystone = (numbers: AskedNumbers): readonly string[] =>
  WAYSTONE_FIELDS.filter((field) => numbers[field] !== undefined).map(
    (field) =>
      `"${field}" is only for a waystone. For another piece say it in "lines", as "#% increased Pack Size in Map" of a tablet.`
  )

/** For when nothing came: a line the app did not know to be one of these numbers finds nothing. */
export const WAYSTONE_NOT_LINES = `A waystone shows ${HEADER_NAMES.map((name) => WAYSTONE_HEADER[name].label).join(', ')} above its lines, and no line finds them: ask for those only by ${WAYSTONE_FIELDS.map((field) => `"${field}"`).join(', ')}. `
