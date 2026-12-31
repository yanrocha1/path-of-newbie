import type { Poe2Build } from '../../../shared/poe2/build'
import { buildOwner } from '../../../shared/poe2/build/build-owner'
import type { ReadBuild, SavedBuild } from './build-files'
import type { Poe2BuildStore } from './build-store'
import type { Bringing, KnownCard, placeOf } from './kept-cards'
import { contentKey } from './same-build'

/** The kept build with the very same content. `stays`: what it has is as good as what came, or has
 *  accepted swaps, so nothing of it is written again. */
type SameContent = { readonly id: string; readonly stays: SavedBuild | null }

const said = ({ character, sets, notes }: Poe2Build): string =>
  JSON.stringify([character, sets, notes])

/** By its own file too: another version of the app may have read the same one in another way. */
function hasSame(kept: SavedBuild, came: ReadBuild): boolean {
  if (said(kept.build) === said(came.build)) {
    return true
  }
  return came.build.source.kind === 'planner'
    ? kept.files?.length === 1 &&
        came.files?.length === 1 &&
        kept.files[0]!.text === came.files[0]!.text
    : kept.xml !== null && contentKey(kept.xml) === contentKey(came.xml)
}

/** Only by what is in it: a name, a class and an ascendancy may be of two builds.
 *  One of several files put together is never the same as a file alone, nor is what is left of them. */
async function sameContentIn(
  came: ReadBuild,
  known: readonly KnownCard[],
  { shelf, paths }: Pick<Poe2BuildStore, 'shelf' | 'paths'>
): Promise<SameContent | null> {
  const { key } = buildOwner(came.build)
  const { current } = shelf.list
  const alike = known
    .filter(({ parts, isOfOther, owner }) => parts.length < 2 && !isOfOther && owner.key === key)
    .toSorted((one, other) => Number(other.id === current) - Number(one.id === current))
  for (const { id } of alike) {
    const roots = await paths.roots(id)
    if (roots && hasSame(roots.original, came)) {
      const { original, swaps } = roots
      return { id, stays: !swaps && original.files && !original.isReadBefore ? original : null }
    }
    if (roots?.swaps && hasSame(roots.swaps, came)) {
      return { id, stays: roots.swaps }
    }
  }
  return null
}

/** In the store's turn: what is kept, and which of it this one already is when nobody said where it goes. */
export async function whatIsThere(
  came: ReadBuild,
  store: Pick<Poe2BuildStore, 'shelf' | 'paths'>,
  { into }: Bringing
): Promise<Parameters<typeof placeOf>[1] & { readonly same: SameContent | null }> {
  const { list, cards } = store.shelf
  const known = await store.shelf.known()
  const same = into === undefined ? await sameContentIn(came, known, store) : null
  return { known, list, ids: [...cards.keys()], same }
}
