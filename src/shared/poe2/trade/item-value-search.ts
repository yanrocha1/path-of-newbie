import { isUnreadGem } from '../copied-item/about-item'
import type { CopiedHead } from '../copied-item/item-text'
import { isBoundItem } from '../copied-item/item-types'
import type { BaseFacts } from './base-facts'
import { linesOfItem, SEARCHED_UNWORN, type ItemLines } from './copied-lines'
import { gemSearch } from './gem-search'
import { nameSearch } from './name-search'
import { notCompared, withSkillsOfMods } from './not-compared'
import { ownSearch } from './own-search'
import type { TradeStats } from './trade-stats'
import type { UniqueRolls } from './unique-rolls'
import { uniqueSearch } from './unique-search'
import { moreSockets, valueSearch, type ValueSearch } from './value-search'

/** Whether there is a search to try; the site's own list may still not have it. A search by a name the
 *  site does not know is refused whole, and then no other gem would be looked for. */
export function isSearched(text: string, head: CopiedHead, isUnnamed = false): boolean {
  if (gemSearch(text)) {
    return !isUnreadGem(head)
  }
  const item = linesSearched(text)
  return item ? !(isUnnamed && item.rarity === 'Unique') : !isUnnamed && nameSearch(text) !== null
}

/** While the game keeps back what an item has, only what nobody wears is sold as it is. */
function linesSearched(text: string): ItemLines | null {
  const item = linesOfItem(text)
  return item && (!item.unidentified || SEARCHED_UNWORN.includes(item.itemClass)) ? item : null
}

/** What its runes give is no part of the item. */
const isOfItem = (line: string): boolean => !line.includes('(rune)')

/** The one way from a copied item to what is looked for of it, for the screen and for the AI. Null when
 *  the app knows no search for one like it. `missed`: its lines that have no certain English. */
export async function searchOfItem(
  text: string,
  known: {
    readonly stats: () => Promise<TradeStats>
    readonly uniques: () => Promise<UniqueRolls>
    readonly bases?: () => Promise<BaseFacts>
  },
  missed: readonly string[] = []
): Promise<ValueSearch | null> {
  if (isBoundItem(text)) {
    return null
  }
  const gem = gemSearch(text)
  if (gem) {
    return gem
  }
  const copied = linesSearched(text)
  if (!copied) {
    return nameSearch(text)
  }
  const [stats, bases] = await Promise.all([known.stats(), known.bases?.() ?? new Map()])
  const item = withSkillsOfMods(copied, bases, stats)
  const isUnread = item.isHeaderUnread || missed.some(isOfItem)
  const search =
    item.rarity === 'Unique' && !item.unidentified
      ? uniqueSearch(item, stats, await known.uniques(), isUnread)
      : valueSearch(item, stats)
  if (!search) {
    return null
  }
  const sockets = moreSockets(item)
  const own = search.byBase ? null : ownSearch(item, search.query, stats, sockets)
  const apart = notCompared(item, bases, {
    has: Object.keys(sockets).length > 0,
    areAsked: item.rarity !== 'Rare'
  })
  return {
    ...search,
    ...(own && { own }),
    ...(apart.length > 0 && { apart }),
    ...(isUnread && { blind: true, isUnread: true })
  }
}
