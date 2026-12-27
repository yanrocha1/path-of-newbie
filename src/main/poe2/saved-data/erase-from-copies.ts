import { readdir, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { withoutAnswers } from '../../../shared/poe2/atlas/atlas-points-text'
import { ATLAS_POINTS_FILE } from '../atlas/atlas-points-file'
import { DOCUMENTS_FOLDER } from '../documents/documents-folder'
import { PATH_FILE, readNote } from '../paths/path-files'
import { isMissing, isThere, writeWhole } from './held-files'
import { copiesFolder } from './safe-copies'
import { SAFE_FOLDER } from './safe-state'
import { at, CHOICES_FILE, otherBuildsFiles, UNSENT_FILE } from './saved-files'

/** Every folder with files as they were: the copies, half ones too, and what did not open. */
async function keptFolders(folder: string): Promise<string[]> {
  const roots = [copiesFolder(folder), path.join(folder, SAFE_FOLDER, 'aside')]
  const found = await Promise.all(
    roots.map(async (root) => {
      try {
        return (await readdir(root)).map((name) => path.join(root, name))
      } catch (error) {
        if (isMissing(error)) {
          return []
        }
        throw error
      }
    })
  )
  return found.flat()
}

/** What the person erases in the app must not stay in a copy of it. */
export async function eraseFromCopies(folder: string, files: readonly string[]): Promise<void> {
  for (const kept of await keptFolders(folder)) {
    for (const file of files) {
      await rm(at(kept, file), { force: true, maxRetries: 5, retryDelay: 100 })
    }
  }
}

/** "Forget what I wrote about me": the profile and the unsent question go, and the answers leave the
 *  points of the Atlas. Every path the AI offered and nobody kept goes too, and the pages it made. */
export async function forgetInCopies(folder: string): Promise<void> {
  await eraseFromCopies(folder, [CHOICES_FILE, UNSENT_FILE])
  for (const kept of await keptFolders(folder)) {
    const pages = path.join(kept, DOCUMENTS_FOLDER)
    await rm(pages, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    for (const file of await otherBuildsFiles(kept)) {
      const place = path.dirname(at(kept, file))
      if (path.basename(file) === PATH_FILE && !(await readNote(place)).kept) {
        await rm(place, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
      }
    }
    const points = at(kept, ATLAS_POINTS_FILE)
    if (await isThere(points)) {
      await writeWhole(points, withoutAnswers(await readFile(points, 'utf8')))
    }
  }
}
