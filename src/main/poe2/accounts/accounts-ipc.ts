import path from 'node:path'
import { BrowserWindow, ipcMain } from 'electron'
import { POE2_ACCOUNTS_CHANNELS, type Poe2AccountAi } from '../../../shared/poe2/accounts'
import type { ClaudeAccountService } from '../../claude-accounts/service'
import type { CodexAccountService } from '../../codex-accounts/service'
import {
  resolveCodexHomeProcessLockKey,
  withCodexHomeProcessLock
} from '../../codex-cli/codex-home-process-lock'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { getProfileUserDataPath } from '../../orca-profiles/profile-storage-paths'
import type { Store } from '../../persistence/loading-store/store'
import { claudeProgram, claudeStatusProgram, codexProgram } from '../sign-in/official-programs'
import type { AntigravityAccount } from '../antigravity/account'
import { keepClaudeVersions } from '../claude-versions/told-by-claude'
import { claudeVersionsBook, type ClaudeVersionsBook } from '../claude-versions/versions-book'
import { claudeAccountReader, codexAccountReader } from './account-reading'
import { isOldAccount } from './old-accounts'
import { personMark, type AccountOwner } from './person-mark'
import { Poe2Accounts, type AccountsOfAi, type SavedAccount } from './poe2-accounts'

type Found = Omit<SavedAccount, 'person'> & Pick<AccountOwner, 'place'>

const marked = (ai: Poe2AccountAi, found: Found[]): Promise<SavedAccount[]> =>
  Promise.all(
    found.map(async ({ place, ...account }) => ({
      ...account,
      person: await personMark(ai, { id: account.id, email: account.email, place })
    }))
  )

function chatgptAccounts(codex: CodexAccountService, store: Store): AccountsOfAi {
  const read = codexAccountReader(codexProgram)
  return {
    list: async () => {
      const { accounts, activeAccountId } = await codex.listAccounts()
      const saved = store.getSettings().codexManagedAccounts
      return {
        activeId: activeAccountId,
        accounts: await marked(
          'chatgpt',
          accounts.flatMap((account) => {
            const record = saved.find((entry) => entry.id === account.id)
            return record && record.managedHomeRuntime !== 'wsl'
              ? [
                  {
                    id: account.id,
                    home: record.managedHomePath,
                    email: account.email || null,
                    place: account.providerAccountId ?? account.workspaceLabel ?? null,
                    nickname: account.displayName ?? null,
                    needsSignIn: record.signedOutAt !== undefined,
                    old: isOldAccount(record.managedHomePath),
                    signedInAt: account.lastAuthenticatedAt
                  }
                ]
              : []
          })
        )
      }
    },
    select: (id) => codex.selectAccount(id),
    rename: (id, name) => codex.renameAccount(id, name),
    remove: (id) => codex.removeAccount(id),
    // Two programs renewing the login of one folder at once would sign it out.
    read: (home) => withCodexHomeProcessLock(resolveCodexHomeProcessLockKey(home), () => read(home))
  }
}

function claudeAccountsOf(
  claude: ClaudeAccountService,
  versions: ClaudeVersionsBook
): AccountsOfAi {
  return {
    list: async () => {
      const { accounts, activeAccountId } = await claude.listAccounts()
      const saved = await marked(
        'claude',
        accounts.flatMap((account) =>
          account.home && account.managedAuthRuntime !== 'wsl'
            ? [
                {
                  id: account.id,
                  home: account.home,
                  email: account.email || null,
                  place: account.organizationUuid ?? null,
                  nickname: account.displayName ?? null,
                  needsSignIn: account.needsSignIn === true,
                  old: isOldAccount(account.home),
                  signedInAt: account.lastAuthenticatedAt
                }
              ]
            : []
        )
      )
      return {
        activeId: activeAccountId,
        accounts: await Promise.all(
          saved.map(async (account) => ({
            ...account,
            versions: await versions.of(account.person)
          }))
        )
      }
    },
    select: (id) => claude.selectAccount(id),
    rename: (id, name) => claude.renameAccount(id, name),
    remove: (id) => claude.removeAccount(id),
    read: claudeAccountReader(claudeProgram, claudeStatusProgram)
  }
}

const ABOUT_ACCOUNTS = [
  'claudeManagedAccounts',
  'activeClaudeManagedAccountId',
  'codexManagedAccounts',
  'activeCodexManagedAccountId',
  'managedAccountDisplayNames'
] as const

/** The person's accounts and limits, for the conversation and the preferences. */
export function registerPoe2Accounts(
  claudeAccounts: ClaudeAccountService,
  codexAccounts: CodexAccountService,
  store: Store,
  antigravity: AntigravityAccount
): void {
  const versions = claudeVersionsBook(getProfileUserDataPath())
  const claude = claudeAccountsOf(claudeAccounts, versions)
  const accounts = new Poe2Accounts(
    {
      chatgpt: chatgptAccounts(codexAccounts, store),
      claude,
      gemini: antigravity.asAccounts()
    },
    (state) => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
          window.webContents.send(POE2_ACCOUNTS_CHANNELS.changed, state)
        }
      }
    }
  )
  keepClaudeVersions({
    book: versions,
    whoIn: async (home) =>
      (await claude.list()).accounts.find((account) => path.relative(account.home, home) === '')
        ?.person ?? null,
    changed: () => accounts.tell()
  })
  // A sign-in or a name changed elsewhere arrives here too.
  store.onSettingsChanged((updates) => {
    if (ABOUT_ACCOUNTS.some((key) => key in updates)) {
      setTimeout(() => {
        accounts
          .tell()
          .catch((error: unknown) => console.warn('[poe2] the accounts were not told:', error))
      })
    }
  })
  const handle = (channel: string, run: (...given: unknown[]) => Promise<unknown>): void => {
    ipcMain.handle(channel, (event, ...given: unknown[]) => {
      if (!isOrcaAppWindowRenderer(event.sender)) {
        throw new Error('Unauthorized renderer for accounts IPC')
      }
      return run(...given)
    })
  }
  const idOf = (value: unknown): string => {
    if (typeof value !== 'string') {
      throw new Error('An account id is needed.')
    }
    return value
  }
  handle(POE2_ACCOUNTS_CHANNELS.get, () => accounts.get())
  handle(POE2_ACCOUNTS_CHANNELS.select, (id) => accounts.select(idOf(id)))
  handle(POE2_ACCOUNTS_CHANNELS.refreshLimits, (id) =>
    accounts.refreshLimits(id === undefined ? undefined : idOf(id))
  )
  handle(POE2_ACCOUNTS_CHANNELS.rename, (id, name) =>
    accounts.rename(idOf(id), typeof name === 'string' ? name : null)
  )
  handle(POE2_ACCOUNTS_CHANNELS.remove, (id) => accounts.remove(idOf(id)))
}
