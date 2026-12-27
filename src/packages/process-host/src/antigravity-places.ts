/** All an opening of Antigravity may say to the program beyond the system's own variables. */
export const ANTIGRAVITY_OWN_ENV_KEYS: readonly string[] = [
  'AGY_CLI_DISABLE_AUTO_UPDATE',
  'AGY_CLI_FORCE_FILE_TOKEN_STORAGE'
]

/** On Windows the program keeps its login in the Credential Manager, one for the whole user: signing
 *  in or out here would sign the person's own Antigravity in or out. This makes it a file of its house. */
export function antigravityKeepsOwnLogin(env: Record<string, string>): void {
  for (const key of Object.keys(env)) {
    if (ANTIGRAVITY_OWN_ENV_KEYS.includes(key.toUpperCase())) {
      delete env[key]
    }
  }
  Object.assign(env, {
    AGY_CLI_DISABLE_AUTO_UPDATE: 'true',
    AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1'
  })
}
