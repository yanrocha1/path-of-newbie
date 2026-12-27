import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ClaudeManagedAccount } from '../../../shared/agent-accounts/managed-account-types'
import {
  readClaudeFolderLogin,
  readClaudeFolderLoginAsync
} from '../../claude-accounts/sign-in/claude-account-folder'
import { CodexAccountIdentity } from '../../codex-accounts/credentials/codex-account-identity'
import { readLoginAuthSnapshot } from '../../codex-accounts/login/codex-login-auth-snapshot'
import { readClaudeOAuthCredentials } from '../../rate-limits/providers/claude/claude-oauth-credentials'
import {
  isCodexAuthFreshForAppServer,
  readCodexBackendTokens,
  readCodexStoredLogin
} from '../../rate-limits/providers/codex/codex-backend-auth'
import {
  readAuthJson,
  readGeminiCredentials
} from '../../rate-limits/providers/gemini/gemini-oauth-sources'
import {
  readGrokAuthSession,
  readGrokAuthSessionAsync
} from '../../rate-limits/providers/grok/grok-auth'
import { rememberClaudeAccounts } from './saved-claude-login'

const opened = vi.hoisted(() => [] as string[])

/** Notes every file whose content was asked for. Asking whether it is there is allowed. */
function noting<T extends object>(real: T): T {
  const reads = [
    'readFile',
    'readFileSync',
    'open',
    'openSync',
    'copyFile',
    'copyFileSync',
    'createReadStream'
  ]
  const noted = Object.fromEntries(
    Object.entries(real)
      .filter(([name]) => reads.includes(name))
      .map(([name, run]) => [
        name,
        (...given: unknown[]) => {
          opened.push(String(given[0]))
          return (run as (...args: unknown[]) => unknown)(...given)
        }
      ])
  )
  return { ...real, ...noted }
}
vi.mock('node:fs', async (original) => {
  const real = noting((await original()) as object)
  return { ...real, default: real }
})
vi.mock('node:fs/promises', async (original) => {
  const real = noting((await original()) as object)
  return { ...real, default: real }
})

let home: string
const loginsOpened = (): string[] => opened.filter((path) => /auth|credentials|oauth/i.test(path))

beforeEach(() => {
  vi.stubEnv('POE2_LOGIN_FILES', undefined)
  home = mkdtempSync(join(tmpdir(), 'poe2-closed-'))
  mkdirSync(join(home, '.claude'))
  writeFileSync(join(home, 'auth.json'), '{"tokens":{"access_token":"bait"}}')
  writeFileSync(join(home, '.credentials.json'), '{"claudeAiOauth":{"accessToken":"bait"}}')
  writeFileSync(join(home, '.claude.json'), '{"oauthAccount":{"emailAddress":"bait@example.com"}}')
  opened.length = 0
})
afterEach(() => {
  vi.unstubAllEnvs()
  rememberClaudeAccounts(() => [])
  rmSync(home, { recursive: true, force: true })
})

it('says a ChatGPT login is there without opening it', async () => {
  expect(
    await readCodexBackendTokens({ codexHomePath: home }, AbortSignal.timeout(5_000))
  ).toBeNull()
  expect(await isCodexAuthFreshForAppServer({ codexHomePath: home })).toBe(false)
  const before = readLoginAuthSnapshot(join(home, 'auth.json'))
  expect(await readCodexStoredLogin(home)).toBe(before)
  expect(new CodexAccountIdentity((path) => path).readFromTrustedHome(home).email).toBeNull()
  writeFileSync(join(home, 'auth.json'), '{"tokens":{"access_token":"another bait"}}')
  expect(readLoginAuthSnapshot(join(home, 'auth.json'))).not.toBe(before)
  expect(readLoginAuthSnapshot(join(home, 'none', 'auth.json'))).toBeNull()
  expect(loginsOpened()).toEqual([])
})

it('says a Claude login is there without opening it', async () => {
  const read = await readClaudeOAuthCredentials({ credentialsFileConfigDir: home })
  expect(read.token).toBeNull()
  expect(read.hasRefreshableCredentials).toBe(process.platform !== 'darwin')
  expect(loginsOpened()).toEqual([])
})

it('takes whose a Claude folder is from the saved account, never from the folder', async () => {
  const state = join(home, '.claude.json')
  expect(readClaudeFolderLogin(state)).toBeNull()
  rememberClaudeAccounts(() => [
    {
      managedAuthPath: home,
      email: 'one@example.com',
      organizationUuid: 'org'
    } as ClaudeManagedAccount
  ])
  const login = { email: 'one@example.com', organizationUuid: 'org', organizationName: null }
  expect(readClaudeFolderLogin(state)).toEqual(login)
  expect(await readClaudeFolderLoginAsync(state)).toEqual(login)
  if (process.platform !== 'darwin') {
    rmSync(join(home, '.credentials.json'))
    expect(readClaudeFolderLogin(state)).toBeNull()
  }
  expect(opened).toEqual([])
})

it('leaves the logins of the other AIs closed', async () => {
  vi.stubEnv('GROK_HOME', home)
  expect(readGrokAuthSession()).toEqual({ status: 'missing' })
  expect(await readGrokAuthSessionAsync()).toEqual({ status: 'missing' })
  expect(await readAuthJson()).toBeNull()
  expect(await readGeminiCredentials()).toBeNull()
  expect(opened).toEqual([])
})
