import type { PlannerItem } from './planner-file'

export const PLACES: Readonly<Record<string, string>> = {
  Weapon1: 'Weapon 1',
  Offhand1: 'Weapon 2',
  Weapon2: 'Weapon 1 Swap',
  Offhand2: 'Weapon 2 Swap',
  Helm1: 'Helmet',
  BodyArmour1: 'Body Armour',
  Gloves1: 'Gloves',
  Boots1: 'Boots',
  Belt1: 'Belt',
  Amulet1: 'Amulet',
  Ring1: 'Ring 1',
  Ring2: 'Ring 2',
  Ring3: 'Ring 3'
}
const CHARMS = ['Charm 1', 'Charm 2', 'Charm 3']
export const BELT = ['Flask 1', 'Flask 2', ...CHARMS]

/** Flasks and charms share one inventory in the game; some sites write the second flask apart, or the
 *  charms as Trinket1, still counted along the whole belt: the first is 2. */
function placeOf({ id, place }: PlannerItem): string | null {
  return id === 'Flask1' || id === 'Trinket1'
    ? (BELT[place ?? 0] ?? null)
    : id === 'Flask2'
      ? 'Flask 2'
      : Object.hasOwn(PLACES, id)
        ? (PLACES[id] ?? null)
        : null
}

/** A Trinket1 where the flasks are was counted from the first charm: it only takes a place that no
 *  other item has at its levels. */
export function placeAmong(item: PlannerItem, all: readonly PlannerItem[]): string | null {
  const { id, place, from, to } = item
  if (id !== 'Trinket1' || (place ?? 0) > 1) {
    return placeOf(item)
  }
  const charm = CHARMS[place ?? 0] ?? null
  return all.some((one) => placeOf(one) === charm && one.from <= to && from <= one.to)
    ? null
    : charm
}
