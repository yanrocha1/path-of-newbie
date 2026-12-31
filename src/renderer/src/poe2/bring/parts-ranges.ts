import { LAST_LEVEL, NEAR_THE_END, type OrderedPart } from '../../../../shared/poe2/build'

export type PartRange<T extends OrderedPart> = {
  /** Null where a phase of the guide is missing. */
  readonly part: T | null
  readonly from: number
  readonly to: number
  /** Only its points told the level. */
  readonly isSure: boolean
  /** The guide goes almost to the last level: there may be no phase for these few. */
  readonly isTail: boolean
}

/** Each phase, in order, with the levels it is for. A missing one shows only where the files themselves
 *  leave levels out: before the first, after the last, or where one ends and the next begins later.
 *  `isWhole` is false for those that go into a build that has others. */
export function partRanges<T extends OrderedPart>(
  ordered: readonly T[],
  isWhole = true
): readonly PartRange<T>[] {
  const missing = (from: number, to: number): PartRange<T> => ({
    part: null,
    from,
    to,
    isSure: true,
    isTail: to === LAST_LEVEL && from > NEAR_THE_END
  })
  return ordered.flatMap((part, at) => {
    const next = ordered[at + 1]
    const until = next ? next.level - 1 : LAST_LEVEL
    const end = part.isSure && part.lastLevel ? Math.min(part.lastLevel, until) : until
    const own = {
      part,
      from: part.level,
      to: Math.max(part.level, end),
      isSure: part.isSure,
      isTail: false
    }
    const isFirstLate = isWhole && at === 0 && part.isSure && part.level > 1
    const isShort = next ? next.isSure && end < until : isWhole
    return [
      ...(isFirstLate ? [missing(1, part.level - 1)] : []),
      own,
      ...(isShort && own.to < until ? [missing(own.to + 1, until)] : [])
    ]
  })
}
