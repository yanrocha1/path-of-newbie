import { LAST_LEVEL, orderParts, type PartFacts } from '../../../../shared/poe2/build'

export type PartRange<T extends PartFacts> = {
  /** Null where a phase of the guide is missing. */
  readonly part: T | null
  readonly from: number
  readonly to: number
  /** Only its points told the level. */
  readonly isSure: boolean
}

/** Each phase with the levels it is for. A missing one shows only where the phase before says where
 *  it ends and the next begins later. */
export function partRanges<T extends PartFacts>(parts: readonly T[]): readonly PartRange<T>[] {
  const ordered = orderParts(parts)
  return ordered.flatMap((part, at) => {
    const next = ordered[at + 1]
    const until = next ? next.level - 1 : LAST_LEVEL
    const end = part.isSure && part.lastLevel ? Math.min(part.lastLevel, until) : until
    const own = { part, from: part.level, to: Math.max(part.level, end), isSure: part.isSure }
    return next?.isSure && end < until
      ? [own, { part: null, from: end + 1, to: until, isSure: true }]
      : [own]
  })
}
