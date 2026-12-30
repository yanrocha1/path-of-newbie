import path from 'node:path'
import { changeFollowed, warn } from './follow-file'
import type { OriginalStore } from './original-store'
import { contentKey } from './same-build'

/** The build on the screens was just brought from a file: by its place or, dropped on the window, only
 *  by its name. The ones brought from it before stay as they are when they come back to the screens. */
export async function othersLetGo(store: OriginalStore, from: string): Promise<void> {
  const [mine, xml] = [await store.folder(), await store.getCurrentXml()]
  if (xml === null) {
    return
  }
  const content = contentKey(xml)
  const file = path.normalize(from)
  const isNamed = (place: string): boolean =>
    path.basename(file) === file && path.basename(place).toLowerCase() === file.toLowerCase()
  for (const folder of (await store.folders()).filter((one) => one !== mine)) {
    await changeFollowed(folder, (followed) =>
      followed.seen === content
        ? followed
        : followed.place === file
          ? null
          : // Only a later saving of the file is news to it.
            isNamed(followed.place)
            ? { ...followed, refused: content, refusedFor: [] }
            : followed
    ).catch(warn)
  }
}
