import { lstat, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { PLANNER_FOLDERS } from '../build/found-builds'
import { isMissing, whileHeld } from '../saved-data/held-files'

const PLANNER_FOLDER = PLANNER_FOLDERS[2]

/** The folder the game's planner reads, inside the game's own. */
export function gamePlace(gameFolder: () => Promise<string | null>) {
  /** Null without the game's folder, or with a link or a file in its place: then the person picks. */
  async function find(): Promise<{ folder: string; isThere: boolean } | null> {
    const game = await gameFolder()
    if (game === null) {
      return null
    }
    const folder = path.join(game, PLANNER_FOLDER)
    try {
      return (await lstat(folder)).isDirectory() ? { folder, isThere: true } : null
    } catch (error) {
      if (isMissing(error)) {
        return { folder, isThere: false }
      }
      throw error
    }
  }
  return {
    find: async (): Promise<string | null> => (await find())?.folder ?? null,
    /** Made when it is missing: the game only makes it the first time its planner opens. */
    async open(): Promise<string | null> {
      const found = await find()
      if (found && !found.isThere) {
        await whileHeld(() => mkdir(found.folder))
      }
      return found?.folder ?? null
    }
  }
}

export type GamePlace = ReturnType<typeof gamePlace>
