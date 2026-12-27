import { constants } from 'node:fs'
import { lstat, open } from 'node:fs/promises'
import path from 'node:path'
import {
  ATLAS_PACKAGE_FILE,
  ATLAS_PACKAGE_MAX_BYTES,
  readAtlasPackage,
  type AtlasPackage
} from '../../../shared/poe2/atlas'

function refused(why: string): null {
  console.warn(`[poe2] ${ATLAS_PACKAGE_FILE} was not used: ${why}`)
  return null
}

/** The person's own Atlas file. Without it the app has no Atlas, and that is not an error. */
export async function readAtlasFile(userDataDir: string): Promise<AtlasPackage | null> {
  const filePath = path.join(userDataDir, ATLAS_PACKAGE_FILE)
  try {
    // Windows has no O_NOFOLLOW, so a link is also looked for by name.
    if (!(await lstat(filePath)).isFile()) {
      return refused('it is not a plain file')
    }
    const file = await open(filePath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    try {
      // One byte more than allowed is enough to know, even if the file grows meanwhile.
      const buffer = Buffer.alloc(Math.min((await file.stat()).size, ATLAS_PACKAGE_MAX_BYTES) + 1)
      let length = 0
      for (let read = -1; read !== 0 && length < buffer.length; length += read) {
        read = (await file.read(buffer, length, buffer.length - length)).bytesRead
      }
      if (length > ATLAS_PACKAGE_MAX_BYTES) {
        return refused(`it has more than ${ATLAS_PACKAGE_MAX_BYTES} bytes`)
      }
      const written = buffer.toString('utf8', 0, length).replace(/^\uFEFF/, '')
      const read = readAtlasPackage(written)
      return read.ok ? read.atlas : refused(read.problem)
    } finally {
      await file.close()
    }
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'ENOENT'
      ? null
      : refused(error instanceof Error ? error.message : 'it could not be read')
  }
}
