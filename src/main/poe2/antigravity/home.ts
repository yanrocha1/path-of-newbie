import { chmod, mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { OWN_HOUSE_ENV } from '@orca/process-host/ai-child-env'
import { loginFileStamp } from '../../../shared/poe2/login-files'
import { writeFileAtomically } from '../../filesystem/atomic-file-publication'
import { getProfileUserDataPath } from '../../orca-profiles/profile-storage-paths'

/** The program's own names, so the commands that take no folder find the same place from the house. */
const PROGRAM_HOME = '.gemini'
const APP_DATA = 'antigravity-cli'
/** Only ever asked whether it is there: no code of the app opens it. */
const LOGIN_FILE = 'antigravity-oauth-token'

/** What stands for the person's own folder: nothing of their Antigravity is in it. */
export const antigravityHouse = (): string =>
  process.env[OWN_HOUSE_ENV] || join(getProfileUserDataPath(), 'ai-home')

export const antigravityHome = (): string => join(antigravityHouse(), PROGRAM_HOME)

/** Said on every opening too: a version that looked elsewhere for its home would still come here. */
export const antigravityHomeArgs = (): string[] => [
  '--gemini-dir',
  antigravityHome(),
  '--app-data-dir',
  APP_DATA
]

const loginFile = (): string => join(antigravityHome(), APP_DATA, LOGIN_FILE)

/** Changes when the program signs in again. Null while nobody is signed in here. */
export const antigravityLoginStamp = (): string | null | undefined => loginFileStamp(loginFile())

/** Without the file nothing opens: the program could look for the person's own login instead. */
export const isAntigravitySignedIn = (): boolean => typeof antigravityLoginStamp() === 'string'

const EVERYTHING = [
  'read_file(*)',
  'write_file(*)',
  'command(*)',
  'mcp(*)',
  'read_url(*)',
  'execute_url(*)',
  'unsandboxed(*)'
]

/** The program asks for everything and allows nothing: who answers is the app's own rule. */
export const ANTIGRAVITY_SETTINGS = {
  auth: { type: 'oauth-personal' },
  toolPermission: 'strict',
  allowNonWorkspaceAccess: false,
  permissions: { allow: [], ask: EVERYTHING, deny: [] }
} as const

/** Where the program would find rules, servers, plugins, skills and commands of a person. */
const CUSTOM = [
  'GEMINI.md',
  'AGENTS.md',
  'settings.json',
  'skills',
  'extensions',
  'plugins',
  'commands',
  ...['mcp_config.json', 'hooks.json', 'skills', 'plugins', 'rules', 'workflows', 'agents'].flatMap(
    (name) => [join('config', name), join(APP_DATA, name)]
  )
]

/** Before every opening: what was allowed "always" or added meanwhile does not last. */
export async function prepareAntigravityHome(): Promise<void> {
  const home = antigravityHome()
  for (const folder of [home, join(home, APP_DATA)]) {
    await mkdir(folder, { recursive: true, mode: 0o700 })
    await chmod(folder, 0o700)
  }
  await Promise.all(
    CUSTOM.map((name) => rm(join(home, name), { recursive: true, force: true, maxRetries: 3 }))
  )
  writeFileAtomically(join(home, APP_DATA, 'settings.json'), JSON.stringify(ANTIGRAVITY_SETTINGS), {
    mode: 0o600
  })
}

/** Everything the program kept for this app, the login and its conversations: only after the person
 *  took the account out. */
export const removeAntigravityHome = (): Promise<void> =>
  rm(antigravityHome(), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
