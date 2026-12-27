import type { AreaLine } from './area-lines'
import { START, TAG } from './log-lines'
import { readNextLines, type LogPlace } from './log-tail'

/** The campaign gave points for the two sets of weapons. `sets` is null where the log may have left some
 *  out: it begins there, or the game spoke a language in which the app does not know that sentence. */
export type GainLine = { readonly at: string; readonly sets: number | null }

const MOST_GIVEN = 24

export const isGainLine = (raw: unknown): raw is GainLine => {
  const { at, sets } = (raw ?? {}) as Record<string, unknown>
  return (
    typeof at === 'string' &&
    (sets === null || (Number.isInteger(sets) && Number(sets) > 0 && Number(sets) <= MOST_GIVEN))
  )
}

/** Only the game's own sentence, whole and in English. What people write has their name or a channel's
 *  mark before it, so nobody can write one in the chat. The other is a level told in another language,
 *  where the app does not know how the points are told. */
const WANTED = new RegExp(
  [
    `${START}${TAG}(?:`,
    String.raw`: You have received (\d{1,2}) Weapon Set Passive Skill Points?\.`,
    String.raw`|: \S{1,60} \([^()\n]{2,40}\) (?!is now level \d)[^\n]{0,60}?(?<![+\d])\d{1,3}(?![\d%])[^\d\n]{0,20}`,
    String.raw`)(?=\r?\n)`
  ].join(''),
  'gu'
)

export const gainsIn = (text: string): readonly GainLine[] =>
  [...text.matchAll(WANTED)]
    .map(([, at = '', sets]) => ({ at, sets: sets === undefined ? null : Number(sets) }))
    .filter(isGainLine)

const keyOf = ({ at, sets }: GainLine): string => `${at} ${sets}`

/** All in time, each once. Of several gaps in a row the last one says it for all: who was there at the
 *  first was there at the last. */
export function withGains(
  known: readonly GainLine[],
  found: readonly GainLine[]
): readonly GainLine[] {
  const seen = new Set(known.map(keyOf))
  const news = found.filter((line) => !seen.has(keyOf(line)) && seen.add(keyOf(line)))
  if (news.length === 0) {
    return known
  }
  const all = [...known, ...news].toSorted((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  return all.filter((line, at) => line.sets !== null || all[at + 1]?.sets !== null)
}

/** Where a file begins: what came before it for those already known, nobody can tell. */
export function beginningOfLog(text: string): readonly GainLine[] {
  const at = /^\uFEFF?(\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d) /m.exec(text)?.[1]
  return at === undefined ? [] : [{ at, sets: null }]
}

/** What was already read, once more and only for this: a file kept by 0.9.0 has none of it. */
export async function gainsUntil(
  log: string,
  end: LogPlace,
  isWanted: () => boolean
): Promise<readonly GainLine[] | null> {
  let place: LogPlace | null = null
  let all: readonly GainLine[] = []
  while (place === null || place.offset < end.offset) {
    if (!isWanted()) {
      return null
    }
    const piece = await readNextLines(log, place)
    if (!piece) {
      break
    }
    const isFirst = place === null || piece.isNewFile
    all = withGains(all, [...(isFirst ? beginningOfLog(piece.text) : []), ...gainsIn(piece.text)])
    place = piece.place
  }
  return all
}

/** How many points for each set every character was given, while the log tells it whole. */
export class GainsBook {
  private waiting: GainLine[] = []
  private readonly of = new Map<string, number | null>()

  /** `there`: the characters known by then. */
  add(line: GainLine, there: readonly string[]): void {
    if (line.sets === null) {
      this.lose(there)
    } else {
      this.waiting.push(line)
    }
  }

  give(who: string): void {
    // Its first point begins its key: what came before that may be of another.
    const isOfAnother = this.waiting.some(({ at }) => at < who.slice(0, at.length))
    const before = this.of.get(who)
    if (isOfAnother || before === null) {
      this.of.set(who, null)
    } else if (this.waiting.length > 0) {
      this.of.set(
        who,
        this.waiting.reduce((sum, { sets }) => sum + (sets ?? 0), before ?? 0)
      )
    }
    this.waiting = []
  }

  /** The game was opened again, and nobody will say whose those were. */
  opened(there: readonly string[]): void {
    if (this.waiting.length > 0) {
      this.lose(there)
    }
    this.waiting = []
  }

  private lose(there: readonly string[]): void {
    there.forEach((who) => this.of.set(who, null))
  }

  forget(who: string): void {
    this.of.delete(who)
  }

  all(): ReadonlyMap<string, number> {
    return new Map(
      [...this.of].flatMap(([who, sets]) =>
        sets !== null && sets <= MOST_GIVEN ? [[who, sets] as const] : []
      )
    )
  }
}

/** Areas and gains in one line of time. */
export type AsideLine = AreaLine | GainLine
export const isGain = (line: AsideLine): line is GainLine => 'sets' in line
export const inTime = (
  areas: readonly AreaLine[],
  gains: readonly GainLine[]
): readonly AsideLine[] =>
  gains.length === 0
    ? areas
    : [...areas, ...gains].toSorted((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
