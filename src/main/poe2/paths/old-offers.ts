import { readNote } from './path-files'
import type { PathShelf } from './path-shelf'

/** Offers nobody kept: the older ones leave first, past this many. */
const MOST_OFFERS = 10

export async function dropOldOffers(
  paths: PathShelf,
  build: string,
  most = MOST_OFFERS
): Promise<void> {
  const offers: { readonly place: string; readonly at: string }[] = []
  for (const place of await paths.others(build)) {
    const { kept, at } = await readNote(paths.folder(build, place))
    if (!kept) {
      offers.push({ place, at })
    }
  }
  const old = offers.toSorted((one, other) => other.at.localeCompare(one.at)).slice(most)
  for (const { place } of old) {
    await paths.drop(build, place)
  }
}
