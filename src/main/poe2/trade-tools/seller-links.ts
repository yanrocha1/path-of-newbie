import { BoundedMap } from '../../../shared/collections/bounded-map'

const MOST_LINKS = 60
/** The link the conversation keeps, and the one that also names who sells. Only in memory: that name is
 *  never shown, told to the AI nor written to the disk, and the conversation is all three. */
const withSeller = new BoundedMap<string, string>({ maxEntries: MOST_LINKS })

export const keepSellerLink = (link: string, exact: string): void => {
  withSeller.set(link, exact)
}

/** What to open for the address of a button. After the app is closed, only the address itself is left. */
export const sellerLink = (address: string): string => withSeller.get(address) ?? address
