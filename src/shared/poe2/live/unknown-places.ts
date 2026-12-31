import type { ItemSlot } from '../highlight-targets'
import { isHandTaken, type WeaponSet } from './own-and-goal'
import type { OwnSlot, SeenPiece } from './own-pieces'
import { placeOf } from './worn-place'

/** Every place whose piece gives resistance, attributes or Spirit: not the flasks nor the charms. */
const BODY: readonly OwnSlot[] = [
  'Helmet',
  'Body Armour',
  'Gloves',
  'Boots',
  'Belt',
  'Amulet',
  'Ring 1',
  'Ring 2'
]
const HANDS: Readonly<Record<WeaponSet, readonly OwnSlot[]>> = {
  1: ['Weapon 1', 'Weapon 2'],
  2: ['Weapon 1 Swap', 'Weapon 2 Swap']
}

/** The places of the body the app knows nothing of: no piece copied, nor said to be empty. While there
 *  is one, nobody knows the resistances, the attributes or the Spirit of the person. */
export const placesUnknown = (
  worn: readonly SeenPiece[],
  bare: readonly OwnSlot[],
  weaponSet: WeaponSet
): readonly OwnSlot[] =>
  [...HANDS[weaponSet], ...BODY].filter(
    (slot) =>
      !worn.some((one) => one.slot === slot) &&
      !bare.includes(slot) &&
      !isHandTaken(worn, weaponSet, placeOf(slot) as ItemSlot)
  )

/** The person said they wear nothing there. */
export const isSaidBare = (
  bare: readonly OwnSlot[] | undefined,
  weaponSet: WeaponSet,
  place: ItemSlot
): boolean =>
  bare?.some(
    (slot) =>
      placeOf(slot) === place &&
      (!slot.startsWith('Weapon') || slot.endsWith(' Swap') === (weaponSet === 2))
  ) === true
