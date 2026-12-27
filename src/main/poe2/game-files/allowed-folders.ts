import { realpathSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import type { FolderRefusal } from '../../../shared/poe2/game-files'
import { documentFolders } from '../build/found-builds'
import { isNetworkOrDevicePath, samePath } from './folder-jail'

/** Where this person's things are; the app may run with another home than theirs. */
export type PersonFolders = {
  /** Every candidate for the Documents folder, OneDrive's included. */
  documents: readonly string[]
  /** The person's whole folder, under each name the app knows it by. */
  homes: readonly string[]
  /** Windows, programs, app data and where the AIs keep their logins. */
  system: readonly string[]
  /** This app's own data. */
  appData: string
  /** Set only in a test launch: nothing outside this folder is listed or read, and nothing at all
   *  when it is null. */
  onlyInside?: string | null
}

/** The folder that stands for the person's in a test launch. */
export const TEST_PERSON_HOME = 'POE2_TEST_PERSON_HOME'

/** Windows gives the app the real Documents whatever home a test sets, so a launch that is not
 *  clearly the person's own counts as a test. */
function isTestLaunch(env: NodeJS.ProcessEnv, isPackaged: boolean): boolean {
  if (env.POE2_FAKE_AI_FOR_TESTS === '1' || env[TEST_PERSON_HOME] !== undefined) {
    return true
  }
  // abrir.ps1 names the person's folder; hidden, it is a test.
  return !isPackaged && (env.ORCA_BACKGROUND_LAUNCH === '1' || !env.POE2_PERSON_USERPROFILE)
}

/** Whether the folder is there and is itself: no link on the way leads to another place. */
function isItsOwnPlace(folder: string): boolean {
  try {
    return samePath(realpathSync.native(folder), path.resolve(folder))
  } catch {
    return false
  }
}

function testPersonFolders(input: PersonInput): PersonFolders {
  const home = input.env[TEST_PERSON_HOME]
  const real = present([input.home, input.documents, input.env.POE2_PERSON_USERPROFILE])
  const usable =
    home !== undefined &&
    path.isAbsolute(home) &&
    !isNetworkOrDevicePath(home) &&
    !real.some((each) => contains(home, each)) &&
    !contains(input.documents, home) &&
    isItsOwnPlace(home)
  return {
    documents: usable
      ? documentFolders({ documents: path.join(home, 'Documents'), homes: [home], env: {} })
      : [],
    homes: usable ? [home] : [],
    system: usable ? [path.join(home, 'AppData')] : [],
    appData: input.appData,
    onlyInside: usable ? home : null
  }
}

type PersonInput = {
  documents: string
  home: string
  appData: string
  env: NodeJS.ProcessEnv
  isPackaged: boolean
}

export function personFolders(input: PersonInput): PersonFolders {
  const { env } = input
  if (isTestLaunch(env, input.isPackaged)) {
    return testPersonFolders(input)
  }
  // POE2_PERSON_*: the person's own folders, when a test launch gives the app another home.
  const homes = present([input.home, env.USERPROFILE, env.POE2_PERSON_USERPROFILE])
  return {
    documents: documentFolders({ documents: input.documents, homes, env }),
    homes,
    system: unique([
      ...present([
        env.SystemRoot,
        env.windir,
        env.ProgramFiles,
        env['ProgramFiles(x86)'],
        env.ProgramW6432,
        env.ProgramData,
        env.APPDATA,
        env.LOCALAPPDATA,
        env.CODEX_HOME,
        env.CLAUDE_CONFIG_DIR
      ]),
      ...homes.map((home) => path.join(home, 'AppData'))
    ]),
    appData: input.appData
  }
}

function present(values: readonly (string | undefined)[]): string[] {
  return unique(values.filter((value) => value !== undefined && path.isAbsolute(value)) as string[])
}

function unique(folders: readonly string[]): string[] {
  return folders.filter(
    (folder, at) => folders.findIndex((other) => samePath(other, folder)) === at
  )
}

function contains(outer: string, inner: string): boolean {
  const inside = path.relative(outer.toLowerCase(), inner.toLowerCase())
  return inside === '' || (!inside.startsWith('..') && !path.isAbsolute(inside))
}

async function realFolder(folder: string): Promise<string | null> {
  try {
    const real = await realpath(folder)
    return (await stat(real)).isDirectory() ? real : null
  } catch {
    return null
  }
}

/** The folder's real place, or why the AI may never be let into it. */
export async function checkFolder(
  folder: string,
  person: PersonFolders
): Promise<{ real: string } | { refused: FolderRefusal }> {
  if (isNetworkOrDevicePath(folder)) {
    return { refused: 'network' }
  }
  const real = path.isAbsolute(folder) ? await realFolder(folder) : null
  if (!real) {
    return { refused: 'not-found' }
  }
  // A letter that stands for another PC shows its true address here.
  if (isNetworkOrDevicePath(real)) {
    return { refused: 'network' }
  }
  if (person.onlyInside !== undefined) {
    const inside = person.onlyInside === null ? null : await realFolder(person.onlyInside)
    // It was no link when the app opened, so another place means it became one.
    if (
      inside === null ||
      !samePath(inside, path.resolve(person.onlyInside ?? '')) ||
      !contains(inside, real)
    ) {
      return { refused: 'not-found' }
    }
  }
  const resolved = async (folders: readonly string[]): Promise<string[]> => [
    ...folders,
    ...(await Promise.all(folders.map(realFolder))).filter((each) => each !== null)
  ]
  const homes = await resolved(person.homes)
  const system = await resolved([...person.system, person.appData])
  if (system.some((each) => contains(each, real))) {
    return { refused: 'system' }
  }
  // .claude, .codex, .ssh and the like, wherever they are.
  if (real.split(path.sep).some((part) => part.startsWith('.'))) {
    return { refused: 'private' }
  }
  const documents = await resolved(person.documents)
  const tooWide =
    real === path.parse(real).root ||
    [...homes, ...system].some((each) => contains(real, each)) ||
    // Another person's whole folder, and OneDrive's.
    homes.some((home) => samePath(path.dirname(home), path.dirname(real))) ||
    documents.some((each) => contains(real, path.dirname(each)))
  return tooWide ? { refused: 'too-wide' } : { real }
}

const GAME_PLACES = [
  { name: 'game', place: ['My Games', 'Path of Exile 2'] },
  { name: 'pob-builds', place: ['Path of Building (PoE2)', 'Builds'] }
] as const

export type AllowedFolder = {
  /** What the AI calls it; the full path would tell it the person's name. */
  name: string
  real: string
  /** Where it is, told without the person's name, so the AI can say where to look. */
  place: string
}

export async function findGameFolders(person: PersonFolders): Promise<AllowedFolder[]> {
  const found: AllowedFolder[] = []
  for (const documents of person.documents) {
    for (const { name, place } of GAME_PLACES) {
      const checked = await checkFolder(path.join(documents, ...place), person)
      if ('real' in checked && !found.some((each) => samePath(each.real, checked.real))) {
        found.push({
          name: freeName(name, found),
          real: checked.real,
          place: `the player's Documents folder, ${place.join(' > ')}`
        })
      }
    }
  }
  return found
}

export function freeName(wanted: string, taken: readonly AllowedFolder[]): string {
  const clean = wanted.replace(/[^\p{L}\p{N} _()-]/gu, '').trim() || 'folder'
  let name = clean
  for (let n = 2; taken.some((each) => samePath(each.name, name)); n++) {
    name = `${clean} ${n}`
  }
  return name
}
