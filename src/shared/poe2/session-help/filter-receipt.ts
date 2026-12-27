import { isUseId } from '../use-build'
import {
  isFilterStep,
  isKeepable,
  type FilterAsked,
  type FilterStep,
  type Keepable
} from './filter-steps'

/** What the AI changed in the filter at once, as the conversation tells it. */
export type FilterReceipt = {
  readonly id: string
  readonly from: FilterStep
  readonly to: FilterStep
  /** Never hidden from now on, and no longer on that list. */
  readonly keep: readonly Keepable[]
  readonly mayHide: readonly Keepable[]
}

export const filterReceipt = (id: string, was: FilterAsked, now: FilterAsked): string =>
  `[filter change] ${id} ${encodeURIComponent(
    JSON.stringify([
      was.step,
      now.step,
      now.keep.filter((one) => !was.keep.includes(one)),
      was.keep.filter((one) => !now.keep.includes(one))
    ])
  )}`

export function filterChangeIn(output: string): FilterReceipt | null {
  const [, id, written = ''] =
    /\[filter change\] ([0-9a-f-]{36}) ([\w%.~!*'()-]+)/.exec(output) ?? []
  try {
    const read: unknown = JSON.parse(decodeURIComponent(written))
    const [from, to, keep, mayHide]: unknown[] = Array.isArray(read) ? read : []
    return isUseId(id) &&
      isFilterStep(from) &&
      isFilterStep(to) &&
      Array.isArray(keep) &&
      keep.every(isKeepable) &&
      Array.isArray(mayHide) &&
      mayHide.every(isKeepable)
      ? { id, from, to, keep, mayHide }
      : null
  } catch {
    return null
  }
}
