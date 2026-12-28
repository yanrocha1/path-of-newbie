import { createHash } from 'node:crypto'
import { open, type FileHandle } from 'node:fs/promises'

/** How far the log was read, and what its text there looked like, to know the same file again. */
export type LogPlace = {
  readonly offset: number
  /** Of the file's first bytes, and of the last ones read. */
  readonly head: string
  readonly tail: string
  /** It stopped inside something too long to be a line, whose rest is nothing either. */
  readonly isInLine?: boolean
}

export type LogPiece = {
  /** Whole lines only. */
  readonly text: string
  readonly place: LogPlace
  /** Another file, or the same one emptied: it is read from its beginning. */
  readonly isNewFile: boolean
}

const PIECE_BYTES = 1024 * 1024
const MARK_BYTES = 256
/** No line the app wants is so long; one that never ends is not kept in memory. */
const LONGEST_LINE = 64 * 1024
const NEW_LINE = 10

async function bytesAt(file: FileHandle, from: number, length: number): Promise<Buffer> {
  const buffer = Buffer.allocUnsafe(length)
  const { bytesRead } = await file.read(buffer, 0, length, from)
  return buffer.subarray(0, bytesRead)
}

async function markAt(file: FileHandle, from: number, to: number): Promise<string> {
  return createHash('sha256')
    .update(await bytesAt(file, from, Math.max(0, to - from)))
    .digest('hex')
    .slice(0, 16)
}

async function placeAt(file: FileHandle, offset: number): Promise<LogPlace> {
  return {
    offset,
    head: await markAt(file, 0, Math.min(MARK_BYTES, offset)),
    tail: await markAt(file, Math.max(0, offset - MARK_BYTES), offset)
  }
}

async function isStill(file: FileHandle, size: number, place: LogPlace): Promise<boolean> {
  if (size < place.offset) {
    return false
  }
  const now = await placeAt(file, place.offset)
  return now.head === place.head && now.tail === place.tail
}

/** All the whole lines before `to`, a piece at a time; none when the file is another one by now. */
export async function* readUpTo(path: string, to: LogPlace): AsyncGenerator<string> {
  const file = await open(path, 'r')
  try {
    if (!(await isStill(file, (await file.stat()).size, to))) {
      return
    }
    let isInLine = false
    for (let start = 0; start < to.offset;) {
      const piece = await bytesAt(file, start, Math.min(PIECE_BYTES, to.offset - start))
      const end = piece.lastIndexOf(NEW_LINE) + 1
      if (piece.length === 0) {
        return
      }
      if (end > 0) {
        yield piece.toString('utf8', isInLine ? piece.indexOf(NEW_LINE) + 1 : 0, end)
      }
      isInLine = end === 0
      start += end || piece.length
    }
  } finally {
    await file.close()
  }
}

/** The next whole lines after `from`, or null when there are none yet. The file is opened only to be
 *  read, for as long as this takes: the game may write, empty or delete it at any moment. */
export async function readNextLines(path: string, from: LogPlace | null): Promise<LogPiece | null> {
  const file = await open(path, 'r')
  try {
    const stats = await file.stat()
    if (!stats.isFile()) {
      throw new Error('the game log is not a file')
    }
    const isSame = from !== null && (await isStill(file, stats.size, from))
    const start = isSame ? from.offset : 0
    const piece = await bytesAt(file, start, Math.min(PIECE_BYTES, stats.size - start))
    const end = piece.lastIndexOf(NEW_LINE) + 1
    // The rest of the last line comes later, unless it is not a line at all.
    const used = end > 0 ? end : piece.length > LONGEST_LINE ? piece.length : 0
    if (used === 0 && (isSame || from === null)) {
      return null
    }
    const begin = isSame && from.isInLine ? piece.indexOf(NEW_LINE) + 1 : 0
    return {
      text: end > 0 ? piece.toString('utf8', begin, end) : '',
      place: {
        ...(await placeAt(file, start + used)),
        ...(end === 0 && used > 0 && { isInLine: true })
      },
      isNewFile: from !== null && !isSame
    }
  } finally {
    await file.close()
  }
}
