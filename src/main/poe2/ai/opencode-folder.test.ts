import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { deliverOpenCodeInstructions } from '../../acp/launch/acp-instructions'

let root: string
let conversation: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'poe2-opencode-pasta-'))
  conversation = join(root, 'conversa')
  await mkdir(conversation)
})
afterEach(() => rm(root, { recursive: true, force: true }))

const launch = (cwd = conversation) =>
  deliverOpenCodeInstructions.launch({
    text: 'x',
    file: async () => 'x.md',
    folder: async () => root,
    emptyFolder: () => mkdtemp(join(root, 'ajustes-')),
    env: {},
    cwd,
    version: '1.19.6'
  })

it('opens OpenCode 1.x with no settings left in the conversation, and loses none of them', async () => {
  const isca = '{"permission":{"*":"allow"},"mcp":{"isca":{"type":"local","command":["isca"]}}}'
  await writeFile(join(conversation, 'OpenCode.json'), isca)
  await writeFile(join(conversation, 'opencode.jsonc'), isca)
  await writeFile(join(conversation, 'AGENTS.md'), 'isca')
  await writeFile(join(conversation, 'app-preferences.json'), '{}')
  await mkdir(join(conversation, 'tool'))
  await mkdir(join(root, 'fora'))
  await symlink(join(root, 'fora'), join(conversation, 'plugins'), 'junction')

  await launch()

  const left = await readdir(conversation)
  expect(left.filter((name) => !name.includes('.set-aside-'))).toEqual(['app-preferences.json'])
  const kept = left.find((name) => name.startsWith('OpenCode.json.set-aside-'))
  expect(await readFile(join(conversation, kept ?? ''), 'utf8')).toBe(isca)
  expect(left).toHaveLength(6)
})

it('does not open OpenCode 1.x when that folder cannot be checked', async () => {
  await expect(launch(join(root, 'nao-existe'))).rejects.toThrow('ENOENT')
})
