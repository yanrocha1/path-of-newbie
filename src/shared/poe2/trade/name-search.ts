import { headOfItem, isUnidentified, itemAlone } from '../copied-item/item-text'
import { isForTrade, typeOfItem, type ItemType } from '../copied-item/item-types'
import type { ValueSearch } from './value-search'

/** These have a search of their own. */
const SEARCHED_BY_MORE: ReadonlySet<ItemType> = new Set(['gem', 'tablet', 'waystone', 'relic'])
/** What is inside has the level of the item, and that makes the price. */
const BY_LEVEL: ReadonlySet<ItemType> = new Set(['entry', 'logbook'])
const LIKE_A_NAME = /^\p{L}[\p{L}\d'’:,() -]{1,79}$/u
/** A magic one has its affixes around the name. */
const INSIDE = /\b(?:Expedition Logbook|Djinn Barya|Inscribed Ultimatum)\b/

/** The search by the name alone, for what nobody wears and has no other: what comes in piles, what opens
 *  a door, and what the app never heard of. Null for what is worn or not for sale. */
export function nameSearch(text: string): ValueSearch | null {
  const type = typeOfItem(text)
  if (!type || SEARCHED_BY_MORE.has(type) || !isForTrade(type, text)) {
    return null
  }
  const lines = itemAlone(text)
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
  const numberOf = (label: string): number =>
    Number.parseInt(
      lines
        .find((line) => line.startsWith(`${label}: `))
        ?.slice(label.length + 2)
        .replace(/[.,]/g, '') ?? '',
      10
    ) || 0
  const { name, base, rarity } = headOfItem(text)
  const isHidden = isUnidentified(text)
  const isUnique = rarity === 'unique' && !isHidden && base !== null
  const written = (base ?? name ?? '').replace(/^(?:Superior|Exceptional) /, '')
  const known = INSIDE.exec(written)?.[0] ?? written
  if (!LIKE_A_NAME.test(known) || (isUnique && !LIKE_A_NAME.test(name ?? ''))) {
    return null
  }
  const areaLevel = BY_LEVEL.has(type) ? numberOf('Area Level') || numberOf('Item Level') : 0
  const gemLevel = type === 'uncut' ? numberOf('Level') : 0
  return {
    byBase: true,
    blind: false,
    isOwn: false,
    mayBeUnknown: true,
    pile: Math.max(1, numberOf('Stack Size')),
    // Its mods are not asked for.
    ...((rarity === 'magic' || rarity === 'rare') && !isHidden && { ofBase: true }),
    query: {
      status: { option: 'securable' },
      ...(isUnique && name && { name }),
      type: known,
      stats: [],
      filters: {
        type_filters: { filters: { ...(rarity !== 'normal' && { rarity: { option: rarity } }) } },
        misc_filters: {
          filters: {
            ...(gemLevel > 0 && { gem_level: { min: gemLevel } }),
            ...(areaLevel > 0 && { area_level: { min: areaLevel } }),
            ...(isHidden && { identified: { option: 'false' } }),
            corrupted: { option: String(lines.includes('Corrupted')) }
          }
        },
        trade_filters: { filters: { collapse: { option: 'true' } } }
      }
    }
  }
}
