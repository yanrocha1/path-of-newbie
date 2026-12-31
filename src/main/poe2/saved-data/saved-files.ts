import { readdir } from 'node:fs/promises'
import path from 'node:path'
import type { SavedPart } from '../../../shared/poe2/saved-data'
import { POE2_VERSION_FILE } from '../app-version/version-memory'
import { ATLAS_POINTS_FILE } from '../atlas/atlas-points-file'
import { BROUGHT_BUILDS_FOLDER } from '../build/brought-builds'
import {
  KEPT_FOLDER,
  KEPT_LIST_FILE,
  POE2_BUILD_OLD_XML_FILE,
  POE2_BUILD_STORAGE_FILE
} from '../build/kept-list'
import { POE2_FOLLOW_FILE } from '../build/follow-file'
import { DOCUMENTS_FOLDER } from '../documents/documents-folder'
import { PERMISSION_FILE } from '../game-files/game-files'
import { PICTURES_FILE } from '../game-pictures/picture-memory'
import { PATH_FILE, PATHS_FOLDER } from '../paths/path-files'
import { SESSION_HELP_FILE } from '../session-help/session-help-file'
import {
  POE2_CAMPAIGN_FILE,
  POE2_LEVELING_AI_FILE,
  POE2_LEVELING_FILE
} from '../leveling/leveling-files'
import { POE2_IMPROVE_FILE } from '../improve/improve-shelf'
import { POE2_PLANS_FILE } from '../plan/plan-shelf'
import { POE2_SHOPPING_FILE } from '../shopping/shopping-shelf'
import { POE2_SWAPS_FILE } from '../swap/swap-history'
import { USED_BUILDS_FILE } from '../use-build/used-file'
import { TO_GAME_CHOICES_FILE } from '../to-game/to-game-choices'
import { POE2_TO_GAME_FILE } from '../to-game/written-files'

export const CHOICES_FILE = 'floating-workspace/app-preferences.json'
export const LIVE_FILE = 'poe2-live.json'
export const LIVE_OFF_FILE = 'poe2-live-off.json'
export const PIECES_FILE = 'poe2-own-pieces.json'
/** How each character was at each level and piece. */
export const SHOTS_FILE = 'poe2-character-shots.json'
export const UNSENT_FILE = 'poe2-window-question.json'
export const CHATS_FILE = 'agent-session-domain.db'
const ACCOUNTS_FILE = 'profile-state.db'
const PROFILES = 'profiles'

/** The app's own files, by the part of the app that loses something without them. Paths here always
 *  have `/`. */
export const PART_OF: Readonly<Record<string, SavedPart>> = {
  [POE2_BUILD_STORAGE_FILE]: 'build',
  [POE2_SWAPS_FILE]: 'build',
  [POE2_PLANS_FILE]: 'build',
  [POE2_IMPROVE_FILE]: 'build',
  [POE2_SHOPPING_FILE]: 'build',
  [POE2_LEVELING_FILE]: 'build',
  [POE2_LEVELING_AI_FILE]: 'build',
  [POE2_FOLLOW_FILE]: 'build',
  [KEPT_LIST_FILE]: 'build',
  [USED_BUILDS_FILE]: 'build',
  [ATLAS_POINTS_FILE]: 'atlas',
  [POE2_CAMPAIGN_FILE]: 'choices',
  [LIVE_FILE]: 'game',
  [LIVE_OFF_FILE]: 'choices',
  [PIECES_FILE]: 'game',
  [SHOTS_FILE]: 'game',
  [CHOICES_FILE]: 'choices',
  [PERMISSION_FILE]: 'choices',
  'poe2-copied-item.json': 'choices',
  'poe2-trade-site.json': 'choices',
  'poe2-windows.json': 'choices',
  [SESSION_HELP_FILE]: 'choices',
  [TO_GAME_CHOICES_FILE]: 'choices',
  [UNSENT_FILE]: 'choices',
  [CHATS_FILE]: 'chats'
}

/** What each build has of its own: the first one in the app's own folder, the others each in theirs. */
export const OF_ONE_BUILD: readonly string[] = [
  POE2_BUILD_STORAGE_FILE,
  POE2_SWAPS_FILE,
  POE2_PLANS_FILE,
  POE2_IMPROVE_FILE,
  POE2_SHOPPING_FILE,
  POE2_LEVELING_FILE,
  POE2_LEVELING_AI_FILE,
  POE2_FOLLOW_FILE,
  // Only a path of a build has one.
  PATH_FILE
]

const folderIn = (file: string): string => file.slice(0, file.lastIndexOf('/') + 1)
/** The same file, of the same build. */
export const besideBuild = (file: string, name: string): string => `${folderIn(file)}${name}`

/** Of a build beside the first one, or of a path of any of them. */
const isOfOtherBuild = (file: string): boolean =>
  /^(?:poe2-builds\/[^/]+\/(?:poe2-paths\/[^/]+\/)?|poe2-paths\/[^/]+\/)[^/]+$/.test(file) &&
  OF_ONE_BUILD.includes(path.posix.basename(file))

export const partOf = (file: string): SavedPart | undefined =>
  isOfOtherBuild(file) ? 'build' : PART_OF[file]

/** Damaged, each says "off": put aside it would turn on again what the person turned off. */
export const OFF_WHEN_DAMAGED: readonly string[] = [
  LIVE_OFF_FILE,
  'poe2-copied-item.json',
  'poe2-trade-site.json',
  SESSION_HELP_FILE,
  TO_GAME_CHOICES_FILE
]

/** Copied with the rest. When one of these is lost the app makes another. */
const BESIDE = [
  POE2_BUILD_OLD_XML_FILE,
  POE2_VERSION_FILE,
  POE2_TO_GAME_FILE,
  // Not of a part: a damaged one says "no pictures", and put aside it would turn them on.
  PICTURES_FILE,
  'poe2-person-mark.key',
  'orca-profile-index.json',
  'agent-session-authority.key',
  'agent-session-recovery.json',
  'agent-session-recovery-automatic.json'
]

/** Where the AIs' programs keep the conversations, beside their logins: only the conversations. */
const CHAT_FOLDERS = [
  { root: 'ai-home', chats: ['projects', 'sessions'] },
  { root: 'claude-profiles', chats: ['projects'] },
  { root: 'codex-accounts', chats: ['sessions'] },
  { root: 'codex-runtime-home', chats: ['sessions'] }
]
const CHAT_DEPTH = 9

/** Never listed, wherever it is. */
const LOGIN = /credential|oauth|token|^auth\.json|login|secret|cookie/i

/** What a database has not put in its own file yet. */
export const SIDES = ['-wal', '-shm', '-journal'] as const

export const at = (folder: string, file: string): string => path.join(folder, ...file.split('/'))

const isAbsent = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')

async function entries(folder: string) {
  try {
    return await readdir(folder, { withFileTypes: true })
  } catch (error) {
    if (isAbsent(error)) {
      return []
    }
    throw error
  }
}

/** Real files only: a link may lead to what is not the app's. */
async function under(
  folder: string,
  from: string,
  wants: (file: string) => boolean,
  depth: number
): Promise<string[]> {
  if (depth === 0) {
    return []
  }
  const found: string[] = []
  for (const entry of await entries(at(folder, from))) {
    const file = `${from}/${entry.name}`
    if (entry.isDirectory()) {
      found.push(...(await under(folder, file, wants, depth - 1)))
    } else if (entry.isFile() && !LOGIN.test(entry.name) && wants(file)) {
      found.push(file)
    }
  }
  return found
}

/** The builds kept beside the first one, and every path of each. */
export const otherBuildsFiles = async (folder: string): Promise<string[]> => [
  ...(await under(folder, KEPT_FOLDER, isOfOtherBuild, 4)),
  ...(await under(folder, PATHS_FOLDER, isOfOtherBuild, 2))
]

/** The databases with the accounts' names and the app's settings; the app does not open without. */
export async function accountsFiles(folder: string): Promise<string[]> {
  const profiles = (await entries(at(folder, PROFILES))).filter((entry) => entry.isDirectory())
  const files = await Promise.all(
    profiles.map(async ({ name }) =>
      (await entries(at(folder, `${PROFILES}/${name}`)))
        .filter((entry) => entry.isFile() && entry.name === ACCOUNTS_FILE)
        .map((entry) => `${PROFILES}/${name}/${entry.name}`)
    )
  )
  return files.flat()
}

/** Everything of the person's that is the app's to copy: never a login, nor the browser's files. */
export async function savedFiles(folder: string): Promise<string[]> {
  const root = new Set(
    (await entries(folder)).filter((entry) => entry.isFile()).map(({ name }) => name)
  )
  const choices = await under(folder, 'floating-workspace', (file) => file === CHOICES_FILE, 1)
  const inRoot = [
    ...Object.keys(PART_OF).filter((file) => root.has(file)),
    ...BESIDE.filter((file) => root.has(file)),
    ...(root.has(`${CHATS_FILE}-wal`) ? [`${CHATS_FILE}-wal`] : [])
  ]
  const profiles = await under(
    folder,
    PROFILES,
    (file) => /^profiles\/[^/]+\/profile-state\.db(-wal|\.authority)?$/.test(file),
    2
  )
  const accounts = await under(
    folder,
    'claude-profiles',
    (file) => /^claude-profiles\/[^/]+\/profile\.json$/.test(file),
    2
  )
  const chats = await Promise.all(
    CHAT_FOLDERS.map(({ root: from, chats: names }) =>
      under(
        folder,
        from,
        (file) =>
          file.endsWith('.jsonl') &&
          file.split('/').some((folderName) => names.includes(folderName)),
        CHAT_DEPTH
      )
    )
  )
  const builds = await otherBuildsFiles(folder)
  const brought = await under(folder, BROUGHT_BUILDS_FOLDER, (file) => file.endsWith('.json'), 1)
  const documents = await under(folder, DOCUMENTS_FOLDER, (file) => file.endsWith('.json'), 1)
  const attached = await under(folder, 'agent-session-attachments', () => true, CHAT_DEPTH)
  return [
    ...inRoot,
    ...builds,
    ...choices,
    ...profiles,
    ...accounts,
    ...brought,
    ...documents,
    ...chats.flat(),
    ...attached
  ]
}
