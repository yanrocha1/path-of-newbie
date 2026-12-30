import path from 'node:path'
import { toPoe2BuildErrorCode, type Poe2Build } from '../../../shared/poe2/build'
import type { FollowTaken } from '../../../shared/poe2/followed-build'
import { likeness } from './another-build'
import { changeFollow, readFollow, warn } from './follow-file'
import { nameOf, type PendingBuild } from './follow-news'
import { othersLetGo } from './let-go'
import type { OriginalStore } from './original-store'

/** The folder of the kept build that this file had before, when what it has now is that one again. */
async function restingAs(
  store: OriginalStore,
  { build, content }: PendingBuild,
  place: string
): Promise<string | null> {
  let best: { readonly folder: string; readonly alike: number } | null = null
  for (const folder of await store.folders()) {
    const { rested } = await readFollow(folder)
    const kept = rested?.place === path.normalize(place) ? await store.originalIn(folder) : null
    if (!rested || kept?.source.importedAt !== rested.of) {
      continue
    }
    const alike = rested.seen === content ? Infinity : likeness(kept, build)
    if (alike !== null && alike > (best?.alike ?? -1)) {
      best = { folder, alike }
    }
  }
  return best?.folder ?? null
}

/** Puts what was read of the file on the screens. Another build never goes over the one here: it comes
 *  `beside`, or is `again` one already kept of this file, which then follows it and takes the change as
 *  any other. */
export async function bringIn(
  store: OriginalStore,
  pending: PendingBuild,
  place: string
): Promise<{ readonly taken: FollowTaken; readonly beside?: Poe2Build }> {
  const { news, over, build, xml } = pending
  try {
    if (!news.isOther) {
      return { taken: (await store.saveOver(over, build, xml)) ? 'done' : 'stale' }
    }
    if ((await store.getCurrentXml()) !== over) {
      return { taken: 'stale' }
    }
    const resting = await restingAs(store, pending, place)
    if (resting !== null) {
      await store.useIn(resting)
      await changeFollow(resting, (kept) => ({
        ...kept,
        followed: kept.rested,
        left: null,
        rested: null
      }))
      await othersLetGo(store, place, { rests: true }).catch(warn)
      return { taken: 'done' }
    }
    const beside = await store.bringBeside(xml, nameOf(place))
    await othersLetGo(store, place, { rests: true }).catch(warn)
    return { taken: 'done', beside }
  } catch (error) {
    if (toPoe2BuildErrorCode(error) === 'too-many') {
      return { taken: 'no-room' }
    }
    warn(error)
    return { taken: 'not-saved' }
  }
}
