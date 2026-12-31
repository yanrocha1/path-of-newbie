import path from 'node:path'
import { changeFollow, warn } from './follow-file'
import type { OriginalStore } from './original-store'
import { contentKey } from './same-build'

/** The build on the screens was just brought from a file: by its place or, dropped on the window, only
 *  by its name. The ones brought from it before let it go. By the person's hand they stay as they are
 *  from now on; `rests`: the file only has another build for now, and may come back to them. */
export async function othersLetGo(
  store: OriginalStore,
  from: string,
  { rests = false } = {}
): Promise<void> {
  const [mine, xml] = [await store.folder(), await store.getCurrentXml()]
  if (xml === null) {
    return
  }
  const content = contentKey(xml)
  const file = path.normalize(from)
  const isNamed = (place: string): boolean =>
    path.basename(file) === file && path.basename(place).toLowerCase() === file.toLowerCase()
  const isOfIt = (place: string): boolean => place === file || isNamed(place)
  for (const folder of (await store.folders()).filter((one) => one !== mine)) {
    await changeFollow(folder, (kept) => {
      const { followed, rested } = kept
      if (followed && followed.seen !== content && isOfIt(followed.place)) {
        return { ...kept, followed: null, rested: { ...followed, byHand: !rests } }
      }
      return rested && !rested.byHand && !rests && isOfIt(rested.place)
        ? { ...kept, rested: { ...rested, byHand: true } }
        : kept
    }).catch(warn)
  }
}
