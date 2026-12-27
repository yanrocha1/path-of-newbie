// poe2: the app never reads the person's own folder. `~` is a folder of the app from the very first
// statement of every built main entry, before Orca's modules work out where `.codex` and `.claude` are.
import { OPENCODE_PLACE_KEYS, OWN_HOUSE_ENV } from '@orca/process-host/ai-child-env'
import { LOGIN_FILES_ENV } from '../../src/shared/poe2/login-files'
import identity from '../../src/shared/poe2/app-identity.json'

export const OWN_HOUSE_DIR_NAME = 'ai-home'

/** Set in the person's Windows, these would take the app back to their login, or be one. */
const PERSON_LOGIN_ENV_KEYS = [
  'CLAUDE_CONFIG_DIR',
  'CODEX_HOME',
  'CODEX_SQLITE_HOME',
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'CLAUDE_CODE_OAUTH_TOKEN',
  'OPENAI_API_KEY',
  'CODEX_API_KEY',
  'CODEX_ACCESS_TOKEN',
  // OpenCode's: its login and settings are in these places, or are these values.
  ...OPENCODE_PLACE_KEYS,
  'OPENCODE_CONFIG_CONTENT',
  'OPENCODE_AUTH_CONTENT'
]

/**
 * USERPROFILE stays as it is: Windows and Chromium find the app's own data, the documents and the
 * browser through it. The AI programs get the house as theirs where they are opened (ai-child-env).
 */
export function createOwnHouseBanner(isAppEntry: boolean): string {
  const settle = `
  const developing = !!process.defaultApp
  const asked = process.argv.find((arg) => arg.startsWith('--user-data-dir='))
  const data = (asked && asked.slice(16)) || (developing && env.ORCA_DEV_USER_DATA_PATH) ||
    path.join(env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
      developing ? ${JSON.stringify(identity.devUserDataDirName)} : ${JSON.stringify(identity.userDataDirName)})
  const own = path.resolve(data, ${JSON.stringify(OWN_HOUSE_DIR_NAME)})
  for (const key of Object.keys(env)) {
    if (${JSON.stringify(PERSON_LOGIN_ENV_KEYS)}.includes(key.toUpperCase())) delete env[key]
  }
  env.${OWN_HOUSE_ENV} = own
  env.CLAUDE_CONFIG_DIR = path.join(own, '.claude')
  env.CODEX_HOME = path.join(own, '.codex')
  for (const folder of [env.CLAUDE_CONFIG_DIR, env.CODEX_HOME]) {
    try { require('node:fs').mkdirSync(folder, { recursive: true }) } catch {}
  }`
  return `
;(() => {
  delete process.env.${LOGIN_FILES_ENV}
  if (process.platform !== 'win32') return
  const env = process.env
  const os = require('node:os')
  const path = require('node:path')${isAppEntry ? settle : ''}
  const house = env.${OWN_HOUSE_ENV}
  if (!house) return
  os.homedir = () => house
  require('node:module').syncBuiltinESMExports()
})();
`
}
