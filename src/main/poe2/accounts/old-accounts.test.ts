import {
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OWN_HOUSE_ENV } from '@orca/process-host/ai-child-env'
import { accountHoldsNoLogin } from '../../claude-accounts/selection/claude-account-selection-sync'
import { isOldAccount, stopUsingOldAccounts } from './old-accounts'

const OLD = '11111111-1111-4111-8111-111111111111'
const NEW = '22222222-2222-4222-8222-222222222222'
const CODEX = '33333333-3333-4333-8333-333333333333'

let root: string
let person: string
let app: string

/** Everything the person has, with its contents and the time it was last written. */
function everything(folder: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(folder, { recursive: true, withFileTypes: true }).map((entry) => {
      const path = join(entry.parentPath, entry.name)
      const words = entry.isFile() ? readFileSync(path, 'utf8') : 'folder'
      return [path, `${lstatSync(path).mtimeMs} ${words}`]
    })
  )
}

function bait(path: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `isca ${path}`)
}

const homeOf = (kind: 'claude-profiles' | 'codex-accounts', id: string): string =>
  join(app, kind, id, 'home')

function account(home: string, links: Record<string, string>): void {
  mkdirSync(home, { recursive: true })
  writeFileSync(join(home, '.claude.json'), '{}')
  for (const [name, target] of Object.entries(links)) {
    mkdirSync(target, { recursive: true })
    symlinkSync(target, join(home, name), 'junction')
  }
}

function settings(claude: string | null, codex: string | null) {
  let now = {
    activeClaudeManagedAccountId: claude,
    activeClaudeManagedAccountIdsByRuntime: { host: claude, wsl: {} },
    activeCodexManagedAccountId: codex,
    activeCodexManagedAccountIdsByRuntime: { host: codex, wsl: {} }
  }
  return {
    getSettings: () => now,
    updateSettings: vi.fn((patch: Partial<typeof now>) => {
      now = { ...now, ...patch }
    })
  }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'poe2-antiga-'))
  person = join(root, 'pessoa')
  app = join(person, 'AppData', 'Roaming', 'app')
  bait(join(person, '.claude', '.credentials.json'))
  bait(join(person, '.claude', 'projects', 'velho', 'conversa.jsonl'))
  bait(join(person, '.claude', 'skills', 'minha', 'SKILL.md'))
  bait(join(person, '.codex', 'auth.json'))
  bait(join(person, '.codex', 'sessions', '2026', 'rollout.jsonl'))
  bait(join(person, 'notas', 'minha.txt'))
  vi.stubEnv(OWN_HOUSE_ENV, join(app, 'ai-home'))
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(root, { recursive: true, force: true })
})

it('leaves the old accounts without touching anything of the person', async () => {
  const claude = homeOf('claude-profiles', OLD)
  const codex = homeOf('codex-accounts', CODEX)
  account(claude, {
    projects: join(person, '.claude', 'projects'),
    skills: join(person, '.claude', 'skills'),
    minhas: join(person, 'notas')
  })
  bait(join(person, '.claude', 'history.jsonl'))
  linkSync(join(person, '.claude', 'history.jsonl'), join(claude, 'history.jsonl'))
  const { dev, ino } = statSync(join(claude, 'history.jsonl'), { bigint: true })
  writeFileSync(join(claude, 'history.jsonl.orca-profile-link'), `${dev}:${ino}\n`)
  account(codex, { sessions: join(person, '.codex', 'sessions') })
  const bare = (): Record<string, string> =>
    Object.fromEntries(Object.entries(everything(person)).filter(([path]) => !path.startsWith(app)))
  const before = bare()
  const store = settings(OLD, CODEX)

  stopUsingOldAccounts(store, app)

  expect(bare()).toEqual(before)
  expect(Object.keys(before).filter((path) => path.endsWith('conversa.jsonl'))).toHaveLength(1)
  // The link the app never made is the person's own, and stays.
  expect(readdirSync(claude).sort()).toEqual(['.claude.json', 'minhas'])
  expect(readdirSync(codex)).toEqual(['.claude.json'])
  expect([isOldAccount(claude), isOldAccount(codex)]).toEqual([true, true])
  // So Orca's own way of choosing an account refuses it too.
  await expect(accountHoldsNoLogin(claude)).resolves.toBe(true)
  expect(store.getSettings()).toMatchObject({
    activeClaudeManagedAccountId: null,
    activeClaudeManagedAccountIdsByRuntime: { host: null },
    activeCodexManagedAccountId: null,
    activeCodexManagedAccountIdsByRuntime: { host: null }
  })
  // The next time there is no link left to tell, and it is still not used.
  const again = settings(OLD, null)
  stopUsingOldAccounts(again, app)
  expect(again.getSettings().activeClaudeManagedAccountId).toBeNull()
})

it('goes on with an account tied only to the app’s own house', () => {
  const home = homeOf('claude-profiles', NEW)
  account(home, { projects: join(app, 'ai-home', '.claude', 'projects') })
  const store = settings(NEW, null)
  stopUsingOldAccounts(store, app)
  expect(store.updateSettings).not.toHaveBeenCalled()
  expect(existsSync(join(home, 'projects'))).toBe(true)
  expect(isOldAccount(home)).toBe(false)
})

it('does nothing where the app has no house of its own', () => {
  vi.stubEnv(OWN_HOUSE_ENV, '')
  const home = homeOf('claude-profiles', OLD)
  account(home, { projects: join(person, '.claude', 'projects') })
  const store = settings(OLD, null)
  stopUsingOldAccounts(store, app)
  expect(store.updateSettings).not.toHaveBeenCalled()
  expect(existsSync(join(home, 'projects'))).toBe(true)
})

it('keeps a prompt history that is not the file the app noted, or that has no other name', () => {
  const tied = (id: string, note: (file: string) => string): string => {
    const home = homeOf('claude-profiles', id)
    account(home, { projects: join(person, '.claude', 'projects') })
    const history = join(home, 'history.jsonl')
    writeFileSync(history, id)
    writeFileSync(`${history}.orca-profile-link`, note(history))
    return history
  }
  const noted = (file: string): string => {
    const { dev, ino } = statSync(file, { bigint: true })
    return `${dev}:${ino}\n`
  }
  // Tied to a file, but not to the one in the note: whose it is nobody knows.
  const other = tied(OLD, () => '1:1\n')
  linkSync(other, join(root, 'outro-nome.jsonl'))
  // The one in the note, and its only copy.
  const only = tied(NEW, noted)

  stopUsingOldAccounts(settings(OLD, null), app)

  expect([isOldAccount(dirname(other)), isOldAccount(dirname(only))]).toEqual([true, true])
  expect(readFileSync(other, 'utf8')).toBe(OLD)
  expect(readFileSync(only, 'utf8')).toBe(NEW)
})

it.each(['home', 'account'])(
  'takes nothing out of an account whose %s folder is itself a link, and does not use it',
  (which) => {
    const home = homeOf('claude-profiles', OLD)
    // The person's own link, which looks just like one the app would have made.
    const place = join(person, 'casa')
    const inside = which === 'home' ? place : join(place, 'home')
    mkdirSync(inside, { recursive: true })
    mkdirSync(join(root, 'disco', 'projects'), { recursive: true })
    symlinkSync(join(root, 'disco', 'projects'), join(inside, 'projects'), 'junction')
    const link = which === 'home' ? home : dirname(home)
    mkdirSync(dirname(link), { recursive: true })
    symlinkSync(place, link, 'junction')
    const store = settings(OLD, null)

    stopUsingOldAccounts(store, app)

    expect(readdirSync(inside)).toEqual(['projects'])
    expect(readdirSync(place)).toEqual([which === 'home' ? 'projects' : 'home'])
    expect(isOldAccount(home)).toBe(true)
    expect(store.getSettings().activeClaudeManagedAccountId).toBeNull()
  }
)
