import { createHash, randomUUID } from 'node:crypto'
import { link, lstat, open, readFile, rename, rm } from 'node:fs/promises'
import path from 'node:path'

const RESERVED = /^(?:con|prn|aux|nul|com[\d¹²³]|lpt[\d¹²³]|conin\$|conout\$) *(?:\.|$)/i

/** A name Windows takes, whatever the build is called. */
export function buildFileName(name: string): string {
  const plain = name
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
  const safe = plain && !RESERVED.test(plain) ? plain : `Build ${plain}`.trim()
  return `${safe}.build`
}

export const digestOf = (content: Buffer | string): string =>
  createHash('sha256').update(content).digest('hex')

/** What is at a place now: nothing, or the digest of a file. A link or a folder is `other`. */
export async function digestAt(filePath: string): Promise<string | 'other' | null> {
  try {
    return (await lstat(filePath)).isFile() ? digestOf(await readFile(filePath)) : 'other'
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null
    }
    throw error
  }
}

export class FileInTheWay extends Error {}

async function putWhereNothingIs(temporary: string, filePath: string): Promise<void> {
  try {
    // Fails when something is there, with no moment in between to lose it.
    await link(temporary, filePath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new FileInTheWay()
    }
    // A disk without links, such as a pen drive's.
    if ((await digestAt(filePath)) !== null) {
      throw new FileInTheWay()
    }
    await rename(temporary, filePath)
  }
}

/** The game never sees half a file: it is written whole beside its place, under a name the game does
 *  not read, and only then takes it. `over` is what may be replaced; null for nothing at all. */
export async function putFile(filePath: string, text: string, over: string | null): Promise<void> {
  const temporary = path.join(path.dirname(filePath), `.path-of-newbie-${randomUUID()}.tmp`)
  try {
    const file = await open(temporary, 'wx')
    try {
      await file.writeFile(text, 'utf8')
      await file.sync()
    } finally {
      await file.close()
    }
    if (over === null) {
      await putWhereNothingIs(temporary, filePath)
    } else {
      const now = await digestAt(filePath)
      if (now !== null && now !== over) {
        throw new FileInTheWay()
      }
      await rename(temporary, filePath)
    }
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined)
  }
}
