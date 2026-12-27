import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type * as NodeOs from 'node:os'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { homedirMock } = vi.hoisted(() => ({ homedirMock: vi.fn<() => string>() }))

vi.mock('node:os', async () => {
  const actual = await vi.importActual<typeof NodeOs>('node:os')
  return { ...actual, homedir: homedirMock }
})

const { syncSystemCodexResourcesIntoManagedHome } = await import('./codex-home-paths')

let root: string
const own = (name: string) => join(root, 'user', '.codex', name)
const managed = (name: string) => join(root, 'managed', name)

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'poe2-codex-home-'))
  homedirMock.mockReturnValue(join(root, 'user'))
  for (const name of ['skills', 'hooks', 'plugins', 'rules']) {
    mkdirSync(own(name), { recursive: true })
    writeFileSync(own(`${name}/theirs.rules`), 'theirs')
  }
  writeFileSync(own('AGENTS.md'), 'theirs')
  mkdirSync(managed('rules'), { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

// A rule of theirs runs a command without Codex ever asking the app.
it("brings nothing of the person's own Codex into the app's", () => {
  syncSystemCodexResourcesIntoManagedHome(managed(''))
  expect(readdirSync(managed(''))).toEqual(['rules'])
  expect(readdirSync(managed('rules'))).toEqual([])
})

it('takes out what an earlier version brought, and never touches the originals', () => {
  symlinkSync(own('skills'), managed('skills'), 'junction')
  symlinkSync(own('AGENTS.md'), managed('AGENTS.md'))
  mkdirSync(managed('plugins'))
  writeFileSync(managed('rules/_orca-global-theirs.rules'), 'theirs')
  writeFileSync(managed('rules/default.rules'), 'of this account')
  syncSystemCodexResourcesIntoManagedHome(managed(''))
  // One the app did not bring stays.
  expect(readdirSync(managed('')).sort()).toEqual(['plugins', 'rules'])
  expect(readdirSync(managed('rules'))).toEqual(['default.rules'])
  for (const name of ['skills', 'hooks', 'plugins', 'rules']) {
    expect(existsSync(own(`${name}/theirs.rules`))).toBe(true)
  }
  expect(existsSync(own('AGENTS.md'))).toBe(true)
})
