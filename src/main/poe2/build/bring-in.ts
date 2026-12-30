import { toPoe2BuildErrorCode, type Poe2Build } from '../../../shared/poe2/build'
import type { FollowTaken } from '../../../shared/poe2/followed-build'
import { warn } from './follow-file'
import { nameOf, type PendingBuild } from './follow-news'
import { othersLetGo } from './let-go'
import type { OriginalStore } from './original-store'

/** Puts what was read of the file on the screens: over the build here, or `beside` it when it is another
 *  one. Closed right after that, the one here still finds in the file the build already kept. */
export async function bringIn(
  store: OriginalStore,
  { news, over, build, xml }: PendingBuild,
  place: string
): Promise<{ readonly taken: FollowTaken; readonly beside?: Poe2Build }> {
  try {
    if (!news.isOther) {
      return { taken: (await store.saveOver(over, build, xml)) ? 'done' : 'stale' }
    }
    if ((await store.getCurrentXml()) !== over) {
      return { taken: 'stale' }
    }
    const beside = await store.bringBeside(xml, nameOf(place))
    await othersLetGo(store, place).catch(warn)
    return { taken: 'done', beside }
  } catch (error) {
    if (toPoe2BuildErrorCode(error) === 'too-many') {
      return { taken: 'no-room' }
    }
    warn(error)
    return { taken: 'not-saved' }
  }
}
