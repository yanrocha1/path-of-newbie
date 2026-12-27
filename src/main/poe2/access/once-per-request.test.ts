import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { AiAccess, setAiAccess, setChatsOfAccess } from './ai-access'
import { personAsks, takeTurn, type ChangeAtOnce } from './once-per-request'

let folder = ''
const chat = { provider: 'claude', permissionMode: 'ask' }
const KINDS: readonly ChangeAtOnce[] = ['filter', 'filter-version', 'route', 'build']
const taken = (id: string): readonly ChangeAtOnce[] =>
  KINDS.filter((kind) => takeTurn(id, kind) !== null)

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'poe2-turns-'))
  const access = new AiAccess({
    userDataDir: folder,
    places: { homes: [folder], appData: folder },
    cwd: () => folder
  })
  access.told(['full-access', 'free-model'])
  setAiAccess(access)
  setChatsOfAccess(() => chat)
  Object.assign(chat, { provider: 'claude', permissionMode: 'full-access' })
})
afterEach(() => {
  setAiAccess(null)
  setChatsOfAccess(() => null)
  rmSync(folder, { recursive: true, force: true })
})

it('changes at once no more than the mode of the conversation says', () => {
  const inMode = (provider: string, permissionMode: string) => {
    Object.assign(chat, { provider, permissionMode })
    personAsks('modes', `${provider} ${permissionMode}`)
    return taken('modes')
  }
  expect(inMode('claude', 'ask')).toEqual([])
  expect(inMode('claude', 'accept-edits')).toEqual(['filter', 'filter-version', 'route'])
  expect(inMode('codex', 'auto')).toEqual(['filter', 'filter-version', 'route'])
  expect(inMode('codex', 'full-access')).toEqual(['filter', 'filter-version', 'route', 'build'])
  expect(inMode('opencode', 'full-access')).toEqual([])
})

it('counts one of each for each message of the person', () => {
  expect(taken('nobody asked here')).toEqual([])
  personAsks('chat', 'm1')
  const turn = takeTurn('chat', 'filter')
  expect(takeTurn('chat', 'filter')).toBeNull()
  // The same message again, as after its program fell.
  personAsks('chat', 'm1')
  expect(takeTurn('chat', 'filter')).toBeNull()
  turn?.giveBack()
  expect(taken('chat')).toEqual(['filter', 'filter-version', 'route', 'build'])
  personAsks('chat', 'm2')
  expect(taken('chat')).toEqual(['filter', 'filter-version', 'route', 'build'])
})
