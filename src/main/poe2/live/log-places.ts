import path from 'node:path'
import { isNetworkOrDevicePath } from '../game-files/folder-jail'
import { findGameLog, windowsGamePlaces } from './find-game-log'

/** In a test launch the game is only looked for here, inside the folder that stands for the person's. */
export const TEST_GAME_FOLDER = path.join('Games', 'Path of Exile 2')

const isInside = (outer: string, inner: string): boolean => {
  const inside = path.relative(outer, inner)
  return !inside.startsWith('..') && !path.isAbsolute(inside)
}

/** Also of a log known from before: what was kept is a file, and anything can change a file. */
export function mayReadLog(log: string, onlyInside: string | null | undefined): boolean {
  return (
    !isNetworkOrDevicePath(log) &&
    (onlyInside === undefined || (onlyInside !== null && isInside(onlyInside, log)))
  )
}

export const findLogIn = (onlyInside: string | null | undefined): Promise<string | null> =>
  findGameLog(
    onlyInside === undefined
      ? windowsGamePlaces()
      : {
          steamFolders: [],
          gameFolders: onlyInside ? [path.join(onlyInside, TEST_GAME_FOLDER)] : [],
          usualFolders: []
        }
  )
