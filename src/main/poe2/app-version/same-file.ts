import { createHash } from 'node:crypto'
import {
  closeSync,
  createReadStream,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  type BigIntStats
} from 'node:fs'
import { stat } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { FileAnswer, NewestVersion } from '../../../shared/poe2/app-version'

/** Whether the file the person picked is the published one. It is only read. */
export async function isSameFile(
  path: string,
  wanted: NonNullable<NewestVersion['file']>
): Promise<Exclude<FileAnswer, 'cancelled'>> {
  try {
    const { size } = await stat(path)
    if (size !== wanted.size) {
      return 'wrong'
    }
    const hash = createHash('sha256')
    for await (const part of createReadStream(path)) {
      hash.update(part as Buffer)
    }
    return hash.digest('hex') === wanted.sha256 ? 'right' : 'wrong'
  } catch {
    return 'unreadable'
  }
}

const isUntouched = (a: BigIntStats, b: BigIntStats): boolean =>
  a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeNs === b.mtimeNs

/** The same question, answered before anything else can happen: for the last moment, when the file is
 *  opened next. The path has to be that very file, in a real folder, before and after it is read: what
 *  opens it goes by the path again, and a link could lead elsewhere by then. */
export function isSameFileNow(path: string, wanted: NonNullable<NewestVersion['file']>): boolean {
  try {
    const file = openSync(path, 'r')
    try {
      const before = fstatSync(file, { bigint: true })
      if (before.size !== BigInt(wanted.size) || !lstatSync(dirname(path)).isDirectory()) {
        return false
      }
      const hash = createHash('sha256')
      const part = Buffer.allocUnsafe(1024 ** 2)
      for (let read = readSync(file, part); read > 0; read = readSync(file, part)) {
        hash.update(part.subarray(0, read))
      }
      const now = lstatSync(path, { bigint: true })
      return hash.digest('hex') === wanted.sha256 && now.isFile() && isUntouched(before, now)
    } finally {
      closeSync(file)
    }
  } catch {
    return false
  }
}
