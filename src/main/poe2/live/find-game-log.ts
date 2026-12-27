import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { isNetworkOrDevicePath } from '../game-files/folder-jail'
import { loadWindowsNativeRegistry } from '../../windows/windows-native-registry'

const GAME = 'Path of Exile 2'
/** Epic writes its folders without spaces. */
const GAME_NAMES = [GAME, 'PathOfExile2']
const FIRST_GAME = 'pathofexile'
const LOG = path.join('logs', 'Client.txt')
const DRIVES = [...'CDEFGHIJKLMNOPQRSTUVWXYZ']
const USUAL = [
  ['SteamLibrary', 'steamapps', 'common'],
  ['Steam', 'steamapps', 'common'],
  ['Games', 'Steam', 'steamapps', 'common'],
  ['Program Files (x86)', 'Steam', 'steamapps', 'common'],
  ['Program Files (x86)', 'Grinding Gear Games'],
  ['Program Files', 'Grinding Gear Games'],
  ['Program Files', 'Epic Games'],
  ['Grinding Gear Games'],
  ['Epic Games'],
  ['Games'],
  ['Jogos', 'Steam', 'steamapps', 'common'],
  ['Jogos', 'Epic Games'],
  ['Jogos'],
  []
]

/** Where to look: what the installers left written, and the usual places. */
export type GamePlaces = {
  readonly steamFolders: readonly string[]
  readonly gameFolders: readonly string[]
  /** Where Epic writes down each game it installed. */
  readonly epicLists?: readonly string[]
  readonly usualFolders: readonly string[]
}

function registryText(key: string, name: string): string | null {
  try {
    const registry = loadWindowsNativeRegistry()
    const value = registry.getRegistryKey(registry.HK.CU, key)?.[name]?.value
    return typeof value === 'string' && path.isAbsolute(value) ? path.normalize(value) : null
  } catch {
    return null
  }
}

export function windowsGamePlaces(): GamePlaces {
  const steam = registryText('Software\\Valve\\Steam', 'SteamPath')
  const own = registryText('Software\\GrindingGearGames\\Path of Exile 2', 'InstallLocation')
  return {
    steamFolders: steam ? [steam] : [],
    gameFolders: own ? [own] : [],
    epicLists: process.env.ProgramData
      ? [path.join(process.env.ProgramData, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests')]
      : [],
    usualFolders: DRIVES.flatMap((drive) =>
      USUAL.flatMap((place) => GAME_NAMES.map((name) => path.join(`${drive}:\\`, ...place, name)))
    )
  }
}

/** The libraries Steam lists, on any disk. */
async function steamGames(steam: string): Promise<string[]> {
  const list = await readFile(path.join(steam, 'steamapps', 'libraryfolders.vdf'), 'utf8').catch(
    () => ''
  )
  const libraries = [...list.matchAll(/"path"\s+"((?:[^"\\]|\\.)+)"/g)].map(([, place = '']) =>
    place.replaceAll('\\\\', '\\')
  )
  return [steam, ...libraries].map((folder) => path.join(folder, 'steamapps', 'common', GAME))
}

/** The folder of the game in the lists Epic keeps, one file for each game. */
async function epicGames(lists: string): Promise<string[]> {
  const files = (await readdir(lists).catch(() => [])).filter((name) => name.endsWith('.item'))
  const games = await Promise.all(
    files.map(async (name) => {
      try {
        const game: unknown = JSON.parse(await readFile(path.join(lists, name), 'utf8'))
        const { InstallLocation: folder } = game as { InstallLocation?: unknown }
        return typeof folder === 'string' && path.isAbsolute(folder) ? path.normalize(folder) : null
      } catch {
        return null
      }
    })
  )
  return games.filter((folder) => folder !== null && isSecondGame(folder)) as string[]
}

const isSecondGame = (folder: string): boolean =>
  GAME_NAMES.some((name) => name.toLowerCase() === path.basename(folder).toLowerCase())

/** Asked one after the other: a letter whose other PC is off holds its question for long, and all of
 *  them at once would hold everything else the app reads. */
async function onDrivesThatAreThere(folders: readonly string[]): Promise<string[]> {
  const isThere = new Map<string, boolean>()
  for (const { root } of folders.map((folder) => path.parse(folder))) {
    if (!isThere.has(root)) {
      isThere.set(root, (await stat(root).catch(() => null)) !== null)
    }
  }
  return folders.filter((folder) => isThere.get(path.parse(folder).root))
}

/** When the log was last written, or null when it is not there. */
async function changedAt(log: string): Promise<number | null> {
  try {
    const stats = await stat(log)
    return stats.isFile() ? stats.mtimeMs : null
  } catch {
    return null
  }
}

/** Of the game played last, when there is more than one. */
async function newestLog(folders: readonly string[]): Promise<string | null> {
  const logs = folders
    .filter((folder) => !isNetworkOrDevicePath(folder))
    .map((folder) => path.join(folder, LOG))
  const found = await Promise.all(logs.map(async (log) => ({ log, at: await changedAt(log) })))
  let best: { log: string; at: number } | null = null
  for (const { log, at } of found) {
    if (at !== null && (best === null || at > best.at)) {
      best = { log, at }
    }
  }
  return best?.log ?? null
}

export async function findGameLog(places: GamePlaces): Promise<string | null> {
  const steam = await Promise.all(places.steamFolders.map(steamGames))
  const epic = await Promise.all((places.epicLists ?? []).map(epicGames))
  const usual = await onDrivesThatAreThere(places.usualFolders)
  return newestLog([...steam.flat(), ...epic.flat(), ...places.gameFolders, ...usual])
}

/** The game's log inside the folder the person chose: the game's, the one of its logs, or the one the
 *  game is in, as `common` or `Epic Games`. */
export async function gameLogIn(folder: string): Promise<string | null> {
  if (!path.isAbsolute(folder) || isNetworkOrDevicePath(folder)) {
    return null
  }
  // The first game writes the same sentences about another tree.
  const game = path.basename(folder) === 'logs' ? path.dirname(folder) : folder
  if (path.basename(game).toLowerCase().replaceAll(' ', '') === FIRST_GAME) {
    return null
  }
  const inside = GAME_NAMES.map((name) => path.join(folder, name, LOG))
  for (const log of [path.join(folder, LOG), path.join(folder, path.basename(LOG)), ...inside]) {
    if (path.basename(path.dirname(log)) === 'logs' && (await changedAt(log)) !== null) {
      return log
    }
  }
  return null
}
