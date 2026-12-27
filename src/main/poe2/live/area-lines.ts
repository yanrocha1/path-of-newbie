import type { LevelingActId } from '../../../shared/poe2/leveling/leveling-types'

/** An area of the campaign, or the maps after it, as the game wrote that it was made. */
export type AreaLine = {
  readonly at: string
  readonly act: LevelingActId
  /** Of the area; null in a town, which has the level of the end of its act. */
  readonly level: number | null
}

const ENDGAME_ACT = 7
/** Trials of the ascendancy: also who finished the campaign goes back to them. */
const TRIALS = /^G(?:2_13|3_10)(?:_|$)/
const OF_ACT = /^G([1-6])_/

/** Null for a hideout, a trial or any other place that says nothing of the act. */
export function areaOf(code: string, level: number, at: string): AreaLine | null {
  if (code === 'G_Endgame_Town') {
    return { at, act: ENDGAME_ACT, level: null }
  }
  if (/^Map[A-Z_]/.test(code)) {
    return { at, act: ENDGAME_ACT, level }
  }
  const act = TRIALS.test(code) ? undefined : OF_ACT.exec(code)?.[1]
  return act
    ? { at, act: Number(act) as LevelingActId, level: /_town$/i.test(code) ? null : level }
    : null
}

export function isAreaLine(raw: unknown): raw is AreaLine {
  const { at, act, level } = (raw ?? {}) as Record<string, unknown>
  return (
    typeof at === 'string' &&
    Number.isInteger(act) &&
    Number(act) >= 1 &&
    Number(act) <= ENDGAME_ACT &&
    (level === null || (Number.isInteger(level) && Number(level) >= 0 && Number(level) <= 100))
  )
}

/** The same place made again says nothing new. `openedAt`: from there on it may be of another. */
export function withAreas(
  known: readonly AreaLine[],
  found: readonly AreaLine[],
  opened: readonly string[]
): readonly AreaLine[] {
  const all: AreaLine[] = []
  const keyOf = ({ at, act }: AreaLine): string => `${at} ${act}`
  const seen = new Set(known.map(keyOf))
  const isKnown = new Set(known)
  // A log read again from its beginning tells of places older than the last one known.
  const inTime = [...known, ...found.filter((line) => !seen.has(keyOf(line)))].toSorted((a, b) =>
    a.at < b.at ? -1 : a.at > b.at ? 1 : 0
  )
  for (const line of inTime) {
    const last = all.at(-1)
    const isSame =
      last?.act === line.act &&
      (line.level === null || (last.level !== null && last.level >= line.level)) &&
      !opened.some((at) => last.at <= at && at <= line.at)
    if (isKnown.has(line) || !isSame) {
      all.push(line)
    }
  }
  return all.length === known.length ? known : all
}
