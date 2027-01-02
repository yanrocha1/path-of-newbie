import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isOnWiki } from './picture-address'
import { pictureType } from './picture-bytes'

export const MOST_KEPT_BYTES = 80 * 1024 * 1024

export type PictureStore = {
  /** Null when it is not kept, or no longer opens as a picture. */
  read: (address: string) => Promise<Buffer | null>
  keep: (address: string, bytes: Buffer) => Promise<void>
}

export function pictureStore(folder: string, most = MOST_KEPT_BYTES): PictureStore {
  const fileOf = (address: string): string =>
    path.join(folder, `${createHash('sha256').update(address).digest('hex').slice(0, 40)}.picture`)
  /** Null until the folder is counted once, by the first picture kept. */
  let total: number | null = null
  let writing: Promise<void> = Promise.resolve()

  async function makeRoom(): Promise<void> {
    const kept = await Promise.all(
      (await readdir(folder)).map(async (name) => {
        const file = path.join(folder, name)
        const { size, mtimeMs } = await stat(file)
        return { file, size, mtimeMs }
      })
    )
    total = kept.reduce((sum, { size }) => sum + size, 0)
    for (const { file, size } of kept.toSorted((a, b) => a.mtimeMs - b.mtimeMs)) {
      if (total <= most) {
        break
      }
      await rm(file, { force: true })
      total -= size
    }
  }

  async function write(address: string, bytes: Buffer): Promise<void> {
    const file = fileOf(address)
    await mkdir(folder, { recursive: true })
    await writeFile(`${file}.tmp`, bytes)
    await rename(`${file}.tmp`, file)
    total = total === null ? null : total + bytes.length
    if (total === null || total > most) {
      await makeRoom()
    }
  }

  return {
    read: async (address) => {
      const file = fileOf(address)
      const bytes = await readFile(file).catch(() => null)
      if (bytes && !pictureType(bytes, isOnWiki(address))) {
        total = null
        await rm(file, { force: true }).catch(() => {})
        return null
      }
      return bytes
    },
    keep: (address, bytes) => {
      const written = writing.then(() => write(address, bytes))
      writing = written.catch(() => {})
      return written
    }
  }
}
