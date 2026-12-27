import { lstatSync, realpathSync } from 'node:fs'
import { lstat, realpath } from 'node:fs/promises'
import path from 'node:path'

const SHORT_NAME = /~\d/

/** Windows gives a long name, or one with spaces, a short one too: `C:\Users\MARIAD~1`. The folders to
 *  look at for a link when only such names tell `asked` from its real place; null when more does. */
function whenOnlyShorter(asked: string, real: string): string[] | null {
  if (real.toLowerCase() === asked.toLowerCase()) {
    return []
  }
  const { root } = path.parse(asked)
  const [names, reals] = [asked, real].map((each) => each.slice(root.length).split(path.sep))
  const isOnlyShorter =
    process.platform === 'win32' &&
    path.parse(real).root.toLowerCase() === root.toLowerCase() &&
    names!.length === reals!.length &&
    names!.every(
      (name, at) => SHORT_NAME.test(name) || name.toLowerCase() === reals![at]!.toLowerCase()
    )
  return isOnlyShorter ? names!.map((_, at) => path.join(root, ...names!.slice(0, at + 1))) : null
}

/** The place by its real name; null when it is not there, or a link or another disk is on the way. */
export async function ownPlace(asked: string): Promise<string | null> {
  try {
    const real = await realpath(asked)
    const folders = whenOnlyShorter(asked, real)
    const looks = folders && (await Promise.all(folders.map((each) => lstat(each))))
    return looks && !looks.some((each) => each.isSymbolicLink()) ? real : null
  } catch {
    return null
  }
}

export function ownPlaceSync(asked: string): string | null {
  try {
    const real = realpathSync.native(asked)
    const folders = whenOnlyShorter(asked, real)
    return folders && !folders.some((each) => lstatSync(each).isSymbolicLink()) ? real : null
  } catch {
    return null
  }
}
