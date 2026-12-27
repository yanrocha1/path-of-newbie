import { lstat, mkdir, open, readFile, rename } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { AtlasPointsRead } from '../../../shared/poe2/atlas/atlas-ipc'
import { isAtlasPointsWhole, withoutAnswers } from '../../../shared/poe2/atlas/atlas-points-text'

/** Outside the folder the AIs work in. */
export const ATLAS_POINTS_FILE = 'poe2-atlas-points.json'
/** The last one that was damaged, as it was: only one is kept. */
export const DAMAGED_POINTS_FILE = 'poe2-atlas-points-damaged.json'

/** Another program, as an antivirus, may hold the file for a moment. */
const TRY_AGAIN_MS = [50, 200, 600]
const isHeld = (error: unknown): boolean =>
  error instanceof Error &&
  'code' in error &&
  ['EPERM', 'EACCES', 'EBUSY'].includes(String(error.code))

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT'

/** Also when it is there and does not open. */
const isThere = (file: string): Promise<boolean> =>
  lstat(file).then(
    () => true,
    (error: unknown) => !isMissing(error)
  )

async function textOf(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if (isMissing(error)) {
      return null
    }
    throw error
  }
}

async function whileHeld(change: () => Promise<void>): Promise<void> {
  for (const ms of TRY_AGAIN_MS) {
    try {
      return await change()
    } catch (error) {
      if (!isHeld(error)) {
        throw error
      }
      await wait(ms)
    }
  }
  return change()
}

/** The Atlas of each build: points, routes and answers, as the screen wrote them. */
export class AtlasPointsFile {
  private readonly filePath: string
  private readonly damagedPath: string
  private next: string | null = null
  private forgetting = false
  private writing: Promise<void> | null = null

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, ATLAS_POINTS_FILE)
    this.damagedPath = path.join(userDataDir, DAMAGED_POINTS_FILE)
  }

  /** Throws when it is there and does not open: it is not empty. A damaged one is put aside before
   *  anything is written in its place. */
  async read(): Promise<AtlasPointsRead> {
    await this.writing?.catch(() => undefined)
    const text = await textOf(this.filePath)
    const hasDamaged = await isThere(this.damagedPath)
    if (text === null || isAtlasPointsWhole(text)) {
      return { text, hasDamaged }
    }
    console.error('[poe2] the file with the points of the Atlas is damaged')
    // One with nothing in it does not take the place of one that may still have the points.
    if (!hasDamaged || withoutAnswers(text)) {
      await whileHeld(() => rename(this.filePath, this.damagedPath))
    }
    return { text: null, hasDamaged: true }
  }

  /** Done once the disk has this text or a newer one, and the damaged copy no answers when they are
   *  to be forgotten: in that order, so that the text never says so before it is true. */
  keep(text: string, forgetting = false): Promise<void> {
    this.next = text
    this.forgetting ||= forgetting
    this.writing ??= this.write()
    return this.writing
  }

  private async write(): Promise<void> {
    try {
      // While one is written the next ones wait together: only the last matters.
      let written: string | null = null
      while (written !== this.next) {
        written = this.next
        await this.forgetInDamaged()
        await this.replace(this.filePath, written ?? '')
      }
    } finally {
      this.writing = null
    }
  }

  private async forgetInDamaged(): Promise<void> {
    if (this.forgetting) {
      const damaged = await textOf(this.damagedPath)
      if (damaged !== null) {
        await this.replace(this.damagedPath, withoutAnswers(damaged))
      }
      this.forgetting = false
    }
  }

  /** One rename is the whole change: a stop at any moment leaves the old points or the new ones. */
  private async replace(target: string, text: string): Promise<void> {
    const temporary = `${target}.tmp`
    await mkdir(path.dirname(target), { recursive: true })
    await whileHeld(async () => {
      const file = await open(temporary, 'w')
      try {
        await file.writeFile(text, 'utf8')
        await file.sync()
      } finally {
        await file.close()
      }
    })
    await whileHeld(() => rename(temporary, target))
  }
}
