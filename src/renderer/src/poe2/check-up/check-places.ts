import type { Poe2AskedBy } from '../../../../shared/poe2/engine'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { placeOf } from '../../../../shared/poe2/live/worn-place'

export { placeOf }

export const ATTRIBUTES = { str: 'strength', dex: 'dexterity', int: 'intelligence' } as const
export const CHARMS = ['charm1', 'charm2', 'charm3'] as const satisfies readonly ItemSlot[]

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
