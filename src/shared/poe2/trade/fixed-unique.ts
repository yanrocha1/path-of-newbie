import { linesOfItem } from './copied-lines'
import { uniqueKey, type UniqueRolls } from './unique-rolls'

/** Every copy of this unique is the same, so the price of its name is the price of this one. False when
 *  the lists do not have it, or something was done to this copy. */
export function isFixedUnique(uniques: UniqueRolls, text: string): boolean {
  const item = linesOfItem(text)
  if (!item?.name || !item.base || item.rarity !== 'Unique') {
    return false
  }
  const isTouched =
    item.unidentified ||
    item.corrupted ||
    item.mirrored ||
    item.sanctified ||
    item.fractured ||
    item.enchants.length > 0
  // The level of a skill it gives changes from one to the other, and the lists say it only of the base.
  return (
    !isTouched &&
    item.grants.length === 0 &&
    uniques.get(uniqueKey(item.name, item.base))?.size === 0
  )
}
