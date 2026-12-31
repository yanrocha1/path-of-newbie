import path from 'node:path'
import type { Poe2Build } from '../../../shared/poe2/build'
import { closeness, isGrownFrom, likeness } from './another-build'
import { readFollow } from './follow-file'
import type { ReadBuild } from './follow-news'
import type { OriginalStore } from './original-store'

/** By how much a build has to be closer to the file for it to be that one. */
const CLEARLY = 0.25

/** `here`: the one on the screens after a change. `again`: one this file already had, which goes on from
 *  it. `beside`: neither, and both stay whole. */
export type FileIs =
  | { readonly is: 'here' | 'beside' }
  | { readonly is: 'again'; readonly folder: string }

type Rested = {
  readonly folder: string
  readonly build: Poe2Build
  readonly isSame: boolean
  readonly byHand: boolean
}

async function restedOf(
  store: OriginalStore,
  { content }: ReadBuild,
  place: string
): Promise<readonly Rested[]> {
  const found: Rested[] = []
  for (const folder of await store.folders()) {
    const { rested } = await readFollow(folder)
    if (rested?.place !== path.normalize(place)) {
      continue
    }
    const build = await store.originalIn(folder)
    if (build?.source.importedAt === rested.of) {
      const { seen, byHand } = rested
      found.push({ folder, build, isSame: seen === content, byHand })
    }
  }
  return found
}

/** Which build the file has now. A small build is all inside a bigger one, as if it had only grown: what
 *  this file had before says which of the two came. */
export async function whichBuild(
  store: OriginalStore,
  read: ReadBuild,
  place: string,
  current: Poe2Build
): Promise<FileIs> {
  const { build } = read
  const isHere = likeness(current, build) !== null
  const rested = await restedOf(store, read, place)
  // The one that left by itself first: the person's hand said to leave the other as it is.
  const score = ({ build: kept, isSame, byHand }: Rested): number =>
    (isSame ? Infinity : closeness(kept, build)) - (byHand ? CLEARLY : 0)
  const [best] = rested
    .filter((one) => one.isSame || likeness(one.build, build) !== null)
    .toSorted((one, other) => (score(one) < score(other) ? 1 : -1))
  if (!best) {
    return { is: isHere ? 'here' : 'beside' }
  }
  if (!best.isSame && isHere) {
    if (closeness(best.build, build) < closeness(current, build) + CLEARLY) {
      return { is: 'here' }
    }
    // It may be either, and going over one of them would lose it.
    if (!isGrownFrom(best.build, build)) {
      return { is: 'beside' }
    }
  }
  return best.byHand ? { is: 'beside' } : { is: 'again', folder: best.folder }
}
