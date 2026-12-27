import { join, resolve } from 'node:path'
import type { ClaudeManagedAccount } from '../../../shared/agent-accounts/managed-account-types'
import { loginFileState } from '../../../shared/poe2/login-files'
import type { ClaudeFolderLogin } from '../../claude-accounts/sign-in/claude-account-folder'

let savedAccounts: () => readonly ClaudeManagedAccount[] = () => []

export function rememberClaudeAccounts(accounts: () => readonly ClaudeManagedAccount[]): void {
  savedAccounts = accounts
}

const folder = (path: string): string =>
  process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path)

/**
 * Whose the login in that folder is, as Claude's program told when the person signed in. Null when
 * the folder is of no account of the app, or its login is gone.
 */
export function savedClaudeLogin(configDir: string): ClaudeFolderLogin | null {
  const account = savedAccounts().find(
    (entry) => folder(entry.managedAuthPath) === folder(configDir)
  )
  if (!account) {
    return null
  }
  // On a Mac the login is in the Keychain, so the missing file says nothing there.
  const gone =
    process.platform !== 'darwin' &&
    loginFileState(join(account.managedAuthPath, '.credentials.json')) === 'missing'
  return gone
    ? null
    : {
        email: account.email,
        organizationUuid: account.organizationUuid ?? null,
        organizationName: account.organizationName ?? null
      }
}
