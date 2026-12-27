import { lstat, open } from 'node:fs/promises'
import path from 'node:path'
import { Poe2BuildError } from '../../../shared/poe2/build'
import { ownPlace } from '../game-files/own-place'
import { MAX_PLANNER_FILE_BYTES, MAX_POB_XML_BYTES } from './build-limits'

/** Another PC's folder could make the search hang, and would sign the person in there. */
export function isOnThisPc(folder: string): boolean {
  return path.isAbsolute(folder) && !/^[\\/]{2}/.test(folder)
}

/** By its ending: the game's planner's, and not Path of Building's. */
export const isPlannerFile = (name: string): boolean => /\.build$/i.test(name)

export type BuildFile = { readonly fileName: string; readonly text: string }

/** Reads one build file, and only it. A file that became a link, or whose folder did, is refused. */
export async function readBuildFile(file: string): Promise<BuildFile> {
  const handle = isOnThisPc(file) ? await open(file, 'r').catch(() => null) : null
  if (!handle) {
    throw new Poe2BuildError('invalid-code', 'the build file could not be read')
  }
  try {
    const [opened, named, own] = await Promise.all([
      handle.stat({ bigint: true }),
      lstat(file, { bigint: true }),
      ownPlace(file)
    ])
    const same = named.isFile() && opened.ino === named.ino && opened.dev === named.dev
    if (!same || own === null) {
      throw new Poe2BuildError('invalid-code', 'the build file is now somewhere else')
    }
    if (opened.size > (isPlannerFile(file) ? MAX_PLANNER_FILE_BYTES : MAX_POB_XML_BYTES)) {
      throw new Poe2BuildError('too-large', 'the build file exceeds size limit')
    }
    return { fileName: path.basename(file), text: await handle.readFile('utf8') }
  } finally {
    await handle.close()
  }
}
