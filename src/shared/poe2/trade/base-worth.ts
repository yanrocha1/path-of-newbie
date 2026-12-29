import type { ValueSearch } from './value-search'
import { asFloor, type ListedRange } from './listed-range'

/** What a value is of, when what was searched was not the whole item. */
export type WorthOf = {
  /** Of the base, the name or the category alone: it says nothing of what the lines of the item add. */
  readonly ofBase?: true
  /** Some of its lines were left out of the search. */
  readonly ofPart?: true
}

/** When not all of the item was searched it may be worth more: only from where its price goes up, and never
 *  one to list it for. */
export function asLeast(
  range: ListedRange,
  { ofBase, isPartial }: Pick<ValueSearch, 'ofBase' | 'isPartial'>
): ListedRange & WorthOf {
  if (!ofBase && !isPartial) {
    return range
  }
  const { why } = range
  return {
    ...asFloor(range),
    trust: 'low',
    why: why === 'unknown-mod' ? why : 'without-one',
    ...(ofBase ? { ofBase } : { ofPart: true })
  }
}
