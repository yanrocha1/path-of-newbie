import type { ItemSlot } from '../highlight-targets'
import type { OwnPieces } from './own-pieces'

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

export const placeOf = (slot: string): ItemSlot | undefined => PLACES[slot.replace(/ Swap$/, '')]

/** The app knows what they wear there: the card of a swap, which measures the build, is not shown. */
export const isWornThere = (
  { whose, worn }: Pick<OwnPieces, 'whose' | 'worn'>,
  place: string
): boolean =>
  whose !== 'unsure' && worn.some(({ slot }) => !slot.endsWith(' Swap') && placeOf(slot) === place)
