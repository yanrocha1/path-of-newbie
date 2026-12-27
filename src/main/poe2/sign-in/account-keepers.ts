import { join } from 'node:path'
import type {
  ClaudeManagedAccountSummary,
  ClaudeRateLimitAccountsState,
  CodexManagedAccountSummary,
  CodexRateLimitAccountsState
} from '../../../shared/agent-accounts/managed-account-types'
import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import type { ClaudeAccountService } from '../../claude-accounts/service'
import { isSameClaudeLogin } from '../../claude-accounts/sign-in/claude-account-folder'
import { CodexManagedHomeLifecycle } from '../../codex-accounts/managed-homes/codex-managed-home-lifecycle'
import { CodexManagedHomePath } from '../../codex-accounts/managed-homes/codex-managed-home-path'
import type { CodexAccountService } from '../../codex-accounts/service'
import { toCodexManagedAccountSummary } from '../../codex-accounts/account-management/codex-account-service-types'
import { normalizeCodexRuntimeSelection } from '../../codex-accounts/account-management/runtime-selection'
import type { Store } from '../../persistence/loading-store/store'
import type { AccountKeeper } from './keep-accounts'
import { tidyUnfinishedSignIns } from './unfinished-sign-in'

export type ClaudeKeeper = AccountKeeper<ClaudeManagedAccountSummary, ClaudeRateLimitAccountsState>
export type CodexKeeper = AccountKeeper<CodexManagedAccountSummary, CodexRateLimitAccountsState>

const rootOf = (folder: string): string => join(getAppEnvironment().getPath('userData'), folder)

export function claudeKeeper(claude: ClaudeAccountService): ClaudeKeeper {
  return {
    list: () => claude.listAccounts(),
    add: () => claude.addAccount(),
    select: (id) => claude.selectAccount(id),
    rename: (id, name) => claude.renameAccount(id, name),
    remove: (id) => claude.removeAccount(id),
    // A company it did not tell may be another account of the same email.
    same: (one, other) =>
      isSameClaudeLogin(one, other) &&
      (one.organizationUuid ?? null) === (other.organizationUuid ?? null),
    tidy: () =>
      tidyUnfinishedSignIns({
        root: rootOf('claude-profiles'),
        isSaved: (id) => claude.listAccounts().accounts.some((account) => account.id === id),
        remove: (accountId) => claude.cancelSignIn({ accountId, runtime: 'host' })
      })
  }
}

/**
 * One email may hold a personal and a company place, which are two accounts. An email or a place the
 * program did not tell never makes two accounts one: the older of them would be deleted.
 */
export function isSameCodexAccount(
  one: CodexManagedAccountSummary,
  other: CodexManagedAccountSummary
): boolean {
  const email = one.email.trim().toLowerCase()
  return (
    email !== '' &&
    email === other.email.trim().toLowerCase() &&
    (one.providerAccountId && other.providerAccountId
      ? one.providerAccountId === other.providerAccountId
      : (one.workspaceLabel ?? null) === (other.workspaceLabel ?? null))
  )
}

export function codexKeeper(
  codex: CodexAccountService,
  store: Pick<Store, 'getSettings'>
): CodexKeeper {
  const homes = new CodexManagedHomeLifecycle(new CodexManagedHomePath())
  return {
    list: () => {
      const settings = store.getSettings()
      return {
        accounts: settings.codexManagedAccounts.map((account) =>
          toCodexManagedAccountSummary(account, settings.managedAccountDisplayNames)
        ),
        activeAccountId: normalizeCodexRuntimeSelection(settings).host
      }
    },
    add: () => codex.addAccount(),
    select: (id) => codex.selectAccount(id),
    rename: (id, name) => codex.renameAccount(id, name),
    remove: (id) => codex.removeAccount(id),
    same: isSameCodexAccount,
    tidy: () =>
      tidyUnfinishedSignIns({
        root: rootOf('codex-accounts'),
        isSaved: (id) =>
          store.getSettings().codexManagedAccounts.some((account) => account.id === id),
        remove: async (accountId, home) => {
          await homes.safeRemove(home, accountId)
        }
      })
  }
}
