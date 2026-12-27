import { lstat, realpath, rm } from 'node:fs/promises'
import path from 'node:path'

/** Takes the build's summary out of the AI's folder, only while that is really the app's own. */
export async function removeCompanionSummary(userDataDir: string, file: string): Promise<void> {
  try {
    const folder = path.dirname(file)
    if (!(await lstat(folder)).isDirectory()) {
      return
    }
    const inside = path.relative(await realpath(userDataDir), await realpath(folder))
    if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) {
      return
    }
    await rm(file, { force: true })
  } catch {
    // Missing or inaccessible companion folder has no summary left to clear.
  }
}
