import { readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const PICTURES_FILE = 'poe2-game-pictures.json'

/** What outlives the app being closed: the person's choice, and when the site was last a trouble. */
export type PictureMemory = {
  on: boolean
  /** When the site refused; null when it did not. */
  stoppedAt: number | null
  /** The same of the PoE2 Wiki, which is nobody else's fault. */
  wikiStoppedAt: number | null
  /** When each address last did not come. */
  failed: Record<string, number>
}

export async function readPictureMemory(folder: string): Promise<PictureMemory> {
  try {
    const saved = JSON.parse(await readFile(path.join(folder, PICTURES_FILE), 'utf8')) as Partial<
      Record<keyof PictureMemory, unknown>
    > | null
    return {
      on: saved?.on === true,
      stoppedAt: typeof saved?.stoppedAt === 'number' ? saved.stoppedAt : null,
      wikiStoppedAt: typeof saved?.wikiStoppedAt === 'number' ? saved.wikiStoppedAt : null,
      failed: Object.fromEntries(
        Object.entries(saved?.failed ?? {}).filter(([, at]) => typeof at === 'number')
      )
    }
  } catch (error) {
    // Damaged, it may be of somebody who wants none.
    const on = (error as NodeJS.ErrnoException).code === 'ENOENT'
    return { on, stoppedAt: null, wikiStoppedAt: null, failed: {} }
  }
}

export async function savePictureMemory(folder: string, memory: PictureMemory): Promise<void> {
  const file = path.join(folder, PICTURES_FILE)
  await writeFile(`${file}.tmp`, JSON.stringify(memory))
  await rename(`${file}.tmp`, file)
}
