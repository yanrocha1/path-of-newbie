import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const environment = vi.hoisted(() => ({ path: '', home: '', refresh: vi.fn(async () => {}) }))
vi.mock('../../runtime/agent-session/environment/structured-agent-shell-environment', () => ({
  resolveHostAgentBaseEnvironment: async () => ({
    PATH: environment.path,
    USERPROFILE: environment.home
  }),
  refreshHostAgentBaseEnvironmentAfterMiss: environment.refresh
}))
vi.mock('../../managed-agent-cli/managed-agent-cli-registry', () => ({
  managedAgentCommandFor: () => null
}))

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'poe2-programa-'))
  // An invented home, so the program installed on this PC is never found.
  environment.home = join(root, 'casa')
  environment.path = join(root, 'vazia')
  mkdirSync(environment.home)
})
afterEach(() => {
  vi.clearAllMocks()
  rmSync(root, { recursive: true, force: true })
})

it('finds, like the conversation, a program installed with the app open', async () => {
  const { findOfficialProgram } = await import('./official-programs')
  const folder = join(root, 'recem instalado')
  const file = join(folder, process.platform === 'win32' ? 'codex.exe' : 'codex')
  environment.refresh.mockImplementationOnce(async () => {
    mkdirSync(folder)
    writeFileSync(file, '', { mode: 0o755 })
    environment.path = folder
  })
  await expect(findOfficialProgram('codex')).resolves.toEqual({ command: file, path: folder })
  expect(environment.refresh).toHaveBeenCalledOnce()
})

it('looks again only after a miss, and then says the program is missing', async () => {
  const { claudeProgram, findOfficialProgram } = await import('./official-programs')
  await expect(findOfficialProgram('claude')).resolves.toMatchObject({ command: 'claude' })
  const child = await claudeProgram.start(join(root, 'conta'))
  const error = await new Promise<NodeJS.ErrnoException>((resolve) => child.once('error', resolve))
  expect(error.code).toBe('ENOENT')
})
