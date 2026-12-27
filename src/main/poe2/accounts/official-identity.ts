import type { ClaudeFolderLogin } from '../../claude-accounts/sign-in/claude-account-folder'
import type { CodexAuthIdentity } from '../../codex-accounts/credentials/codex-auth-identity'
import {
  resolveCodexHomeProcessLockKey,
  withCodexHomeProcessLock
} from '../../codex-cli/codex-home-process-lock'
import { claudeStatusProgram, codexProgram } from '../sign-in/official-programs'
import { codexAccountReader } from './account-reading'
import { readClaudeAuthStatus } from './claude-auth-status'

/** Whose the ChatGPT account just signed in to is. What the program does not tell stays unknown. */
export async function readOfficialCodexIdentity(home: string): Promise<CodexAuthIdentity> {
  const read = codexAccountReader(codexProgram)
  const account = await withCodexHomeProcessLock(resolveCodexHomeProcessLockKey(home), () =>
    read(home)
  ).catch(() => {
    // Without internet the program cannot tell. The account is saved, and is read again later.
    console.warn('[poe2] ChatGPT did not say whose the new account is')
    return null
  })
  if (account && !account.signedIn) {
    throw new Error('ChatGPT did not finish signing in to this account.')
  }
  return {
    email: account?.email ?? null,
    providerAccountId: account?.accountId ?? null,
    workspaceLabel: account?.workspace ?? null,
    workspaceAccountId: account?.accountId ?? null
  }
}

/** Null when Claude says nobody is signed in there. An email it does not tell is empty. */
export async function readOfficialClaudeIdentity(home: string): Promise<ClaudeFolderLogin | null> {
  const status = await readClaudeAuthStatus(claudeStatusProgram, home)
  return status.loggedIn
    ? {
        email: status.email ?? '',
        organizationUuid: status.organizationUuid,
        organizationName: status.organizationName
      }
    : null
}
