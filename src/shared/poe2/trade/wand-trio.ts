import { oneOf, type Asked } from './asked-groups'
import type { ItemLines } from './copied-lines'
import type { TradeStatGroup } from './trade-link'

/** Seen in ads: with a high level and only one of the other two, a wand asks for the least there is; with both,
 *  from 3 to 30 times more. */
const TRIO: readonly RegExp[] = [
  /^# to level of all (?:\w+ )?spell skills$/,
  /^(?:#% increased spell damage|gain #% of (?:\w+ )?damage as extra \w+ damage)$/,
  /^#% increased cast speed$/
]

/** The three things that make a wand, when it has them all: the level first, and of each its best line first. */
export function wandTrio(
  { kind, rarity }: Pick<ItemLines, 'kind' | 'rarity'>,
  asked: readonly Asked[]
): readonly (readonly Asked[])[] {
  if (kind !== 'wand' || rarity !== 'Rare') {
    return []
  }
  const best = asked.toSorted((a, b) => b.worth - a.worth)
  const trio = TRIO.map((line) => best.filter(({ like }) => line.test(like?.keys[0] ?? '')))
  return trio.every((lines) => lines.length > 0) ? trio : []
}

/** Those of these things that the search does not ask for already. Any line of one will do. */
export const alsoOf = (
  groups: readonly TradeStatGroup[],
  things: readonly (readonly Asked[])[]
): readonly TradeStatGroup[] =>
  things
    .filter((lines) => {
      const ids = new Set(lines.flatMap(({ filters }) => filters.map(({ id }) => id)))
      return !groups.some(
        ({ filters }) => filters.length > 0 && filters.every(({ id }) => ids.has(id))
      )
    })
    .map(oneOf)
