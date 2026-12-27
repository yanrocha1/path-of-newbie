import { isUnreadGem } from '../copied-item/about-item'
import { isUnidentified, type CopiedHead } from '../copied-item/item-text'
import { linesOfItem } from './copied-lines'
import { gemSearch } from './gem-search'
import type { TradeStats } from './trade-stats'
import type { UniqueRolls } from './unique-rolls'
import { uniqueSearch } from './unique-search'
import { valueSearch, type ValueSearch } from './value-search'

/** Whether there is a search to try; the site's own list may still not have it. A search by a name the
 *  site does not know is refused whole, and then no other gem would be looked for. */
export const isSearched = (text: string, head: CopiedHead): boolean =>
  !isUnidentified(text) &&
  (gemSearch(text) !== null ? !isUnreadGem(head) : linesOfItem(text) !== null)

/** The one way from a copied item to what is looked for of it, for the screen and for the AI. Null when
 *  the app knows no search for one like it. */
export async function searchOfItem(
  text: string,
  known: {
    readonly stats: () => Promise<TradeStats>
    readonly uniques: () => Promise<UniqueRolls>
  }
): Promise<ValueSearch | null> {
  if (isUnidentified(text)) {
    return null
  }
  const gem = gemSearch(text)
  if (gem) {
    return gem
  }
  const item = linesOfItem(text)
  if (!item) {
    return null
  }
  const stats = await known.stats()
  const search =
    item.rarity === 'Unique'
      ? uniqueSearch(item, stats, await known.uniques())
      : valueSearch(item, stats)
  return search && item.isHeaderUnread ? { ...search, blind: true, isUnread: true } : search
}
