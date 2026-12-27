import type { Poe2AskedBy } from '../../../../shared/poe2/engine'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'

/** The engine's name of each place the Build tab shows. */
const PLACES: Readonly<Record<string, ItemSlot>> = {
  'Weapon 1': 'weapon',
  'Weapon 2': 'offhand',
  Helmet: 'helmet',
  'Body Armour': 'body',
  Gloves: 'gloves',
  Boots: 'boots',
  Belt: 'belt',
  Amulet: 'amulet',
  'Ring 1': 'ring1',
  'Ring 2': 'ring2',
  'Flask 1': 'lifeFlask',
  'Flask 2': 'manaFlask',
  'Charm 1': 'charm1',
  'Charm 2': 'charm2',
  'Charm 3': 'charm3'
}
export const ATTRIBUTES = { str: 'strength', dex: 'dexterity', int: 'intelligence' } as const
export const CHARMS = ['charm1', 'charm2', 'charm3'] as const satisfies readonly ItemSlot[]

export const placeOf = (slot: string): ItemSlot | undefined => PLACES[slot.replace(/ Swap$/, '')]
export const isJewel = (slot: string): boolean => slot.startsWith('Jewel ')

/** Only what the Build tab shows: a piece of the other weapon set is not on it. */
export function askingPiece(
  by: Poe2AskedBy | undefined
): `gem:${string}` | `item:${ItemSlot}` | null {
  if (!by) {
    return null
  }
  if ('gem' in by) {
    return `gem:${by.gem}`
  }
  const place = by.slot.endsWith(' Swap') ? undefined : placeOf(by.slot)
  return place ? `item:${place}` : null
}
