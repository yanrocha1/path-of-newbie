import { isOwnSlot, type OwnPlace, type OwnSlot } from '../../../../shared/poe2/live'
import type { TextKey } from '../i18n/texts'

export const SLOT_WORDS = {
  'Weapon 1': 'slotWeapon1',
  'Weapon 2': 'slotWeapon2',
  'Weapon 1 Swap': 'slotSwap1',
  'Weapon 2 Swap': 'slotSwap2',
  Helmet: 'slotHelmet',
  'Body Armour': 'slotBody',
  Gloves: 'slotGloves',
  Boots: 'slotBoots',
  Belt: 'slotBelt',
  Amulet: 'slotAmulet',
  'Ring 1': 'slotRing1',
  'Ring 2': 'slotRing2',
  'Flask 1': 'slotFlask1',
  'Flask 2': 'slotFlask2',
  'Charm 1': 'slotCharm1',
  'Charm 2': 'slotCharm2',
  'Charm 3': 'slotCharm3'
} as const satisfies Record<OwnSlot, TextKey>

export const placeWord = (place: OwnPlace): TextKey =>
  isOwnSlot(place) ? SLOT_WORDS[place] : 'slotJewel'
