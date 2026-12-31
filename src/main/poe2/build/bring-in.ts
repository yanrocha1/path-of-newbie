import { toPoe2BuildErrorCode, type Poe2Build } from '../../../shared/poe2/build'
import type { FollowTaken } from '../../../shared/poe2/followed-build'
import { changeFollow, warn } from './follow-file'
import { nameOf, type PendingBuild } from './follow-news'
import { othersLetGo } from './let-go'
import type { OriginalStore } from './original-store'
import { whichBuild } from './rested-builds'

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
    const current = await store.getCurrent()
    if (!current || (await store.getCurrentXml()) !== over) {
      return { taken: 'stale' }
    }
    const file = await whichBuild(store, pending, place, current)
    if (file.is === 'again') {
      await store.useIn(file.folder)
      await changeFollow(file.folder, (kept) => ({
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
