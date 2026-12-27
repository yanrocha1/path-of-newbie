import type { OwnSlot, WornPiece } from '../../../shared/poe2/live'
import { familyOf, type BaseList, type ItemBase } from './base-list'
import { ownIn, type Wanted } from './wanted-pieces'

/** At least this many levels between two reminders. */
export const LEVELS_BETWEEN = 4
/** Less than this is not worth stopping for. */
const MUCH_BETTER = 1.25
const MOST_SLOTS = 3
/** Where a newer base alone changes the most, in this order. */
const WHERE: readonly OwnSlot[] = [
  'Weapon 1',
  'Weapon 2',
  'Body Armour',
  'Helmet',
  'Boots',
  'Gloves'
]

const newest = (family: readonly ItemBase[], level: number): ItemBase | null =>
  family
    .filter((base) => base.level <= level)
    .toSorted((a, b) => b.level - a.level || (b.worth ?? 0) - (a.worth ?? 0))[0] ?? null

/** The places the build still looks for where a much better base came between the two levels. */
export function worthTheVendors(of: {
  readonly wanted: readonly Wanted[]
  readonly worn: readonly WornPiece[]
  readonly bases: BaseList
  /** The level of the last reminder, or the first one the app saw. */
  readonly since: number
  readonly level: number
}): readonly OwnSlot[] {
  const { wanted, worn, bases, since, level } = of
  if (level - since < LEVELS_BETWEEN) {
    return []
  }
  return WHERE.filter((slot) => {
    const goal = wanted.find((one) => one.slot === slot && one.likeFrom !== null)?.goal
    if (!goal) {
      return false
    }
    const family = familyOf(bases, goal)
    const now = newest(family, level)
    const before = newest(family, since)
    if (!now || now === before || now.level <= since) {
      return false
    }
    const own = ownIn(worn, slot, bases)?.base
    // What the person wears says more than what they could wear then.
    const compared = own?.itemClass === goal.itemClass ? own : before
    return now.worth === null || !compared?.worth || now.worth / compared.worth >= MUCH_BETTER
  }).slice(0, MOST_SLOTS)
}
