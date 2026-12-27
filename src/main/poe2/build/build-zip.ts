import { inflateRawSync } from 'node:zlib'
import { MOST_PARTS, Poe2BuildError } from '../../../shared/poe2/build'
import { MAX_PLANNER_FILE_BYTES } from './build-limits'
import { isPlannerFile, type BuildFile } from './pob-file'

export const MAX_BUILD_ZIP_BYTES = 4 * 1024 * 1024
export const isZipFile = (name: string): boolean => /\.zip$/i.test(name)

/** Of the zip format: the mark, and the size without the names, of each of its records. */
const END = { mark: 0x06054b50, size: 22 }
const LISTED = { mark: 0x02014b50, size: 46 }
const LOCAL = { mark: 0x04034b50, size: 30 }
const LONGEST_COMMENT = 0xffff
const [STORED, DEFLATED] = [0, 8]
const ENCRYPTED = 1

type Listed = {
  readonly name: string
  readonly flags: number
  readonly method: number
  readonly packed: number
  readonly at: number
}

/** The list at the end of the zip. Reading past the end throws, as for any damaged one. */
function listIn(zip: Buffer): readonly Listed[] {
  let end = zip.length - END.size
  while (end >= 0 && zip.readUInt32LE(end) !== END.mark) {
    end = end > zip.length - END.size - LONGEST_COMMENT ? end - 1 : -1
  }
  const found: Listed[] = []
  let at = zip.readUInt32LE(end + 16)
  for (let left = zip.readUInt16LE(end + 10); left > 0; left -= 1) {
    if (zip.readUInt32LE(at) !== LISTED.mark) {
      throw new RangeError('the list of the zip is damaged')
    }
    const [name, extra, comment] = [28, 30, 32].map((place) => zip.readUInt16LE(at + place)) as [
      number,
      number,
      number
    ]
    const starts = at + LISTED.size
    found.push({
      name: zip.toString('utf8', starts, starts + name),
      flags: zip.readUInt16LE(at + 8),
      method: zip.readUInt16LE(at + 10),
      packed: zip.readUInt32LE(at + 20),
      at: zip.readUInt32LE(at + 42)
    })
    at = starts + name + extra + comment
  }
  return found
}

/** Null for one that does not open or is too large, whatever size the zip says it has: it stops there. */
function textOf(zip: Buffer, { flags, method, packed, at }: Listed): string | null {
  try {
    if (zip.readUInt32LE(at) !== LOCAL.mark || flags & ENCRYPTED) {
      return null
    }
    const starts = at + LOCAL.size + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28)
    const inside = zip.subarray(starts, starts + packed)
    if (inside.length < packed || (method === STORED && packed > MAX_PLANNER_FILE_BYTES)) {
      return null
    }
    return method === STORED
      ? inside.toString('utf8')
      : method === DEFLATED
        ? inflateRawSync(inside, { maxOutputLength: MAX_PLANNER_FILE_BYTES }).toString('utf8')
        : null
  } catch {
    return null
  }
}

/** The files of a zip that `isWanted` takes, by their names alone: nothing is written on the disk, and
 *  anything else is not even opened. `left` is of those that did not come. */
export function textsInZip(
  bytes: Uint8Array,
  isWanted: (name: string) => boolean
): { readonly files: readonly BuildFile[]; readonly left: number } {
  if (bytes.byteLength > MAX_BUILD_ZIP_BYTES) {
    throw new Poe2BuildError('too-large', 'the zip exceeds the size limit')
  }
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let listed: readonly Listed[]
  try {
    listed = listIn(zip)
  } catch (error) {
    throw new Poe2BuildError('bad-file', 'the zip did not open', { cause: error })
  }
  const wanted = listed.filter(({ name }) => isWanted(name) && !name.startsWith('__MACOSX/'))
  const files = wanted.slice(0, MOST_PARTS).flatMap((one) => {
    const text = textOf(zip, one)
    return text === null ? [] : [{ fileName: one.name.split(/[\\/]/).at(-1) ?? '', text }]
  })
  return { files, left: wanted.length - files.length }
}

/** The files of the game's planner in a zip. */
export function buildsInZip(bytes: Uint8Array): ReturnType<typeof textsInZip> {
  const found = textsInZip(bytes, isPlannerFile)
  if (found.files.length === 0) {
    throw new Poe2BuildError('bad-file', 'no build of the planner in the zip')
  }
  return found
}
