import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Poe2BuildStore } from '../build/build-store'
import { SwapDesk } from './swap-desk'
import { registerPoe2SwapHandlers } from './swap-ipc'
import { readSwapAhead } from './swap-told'
import { PRETEND_XML } from './swap-pretend.test-support'

type Handler = (event: { sender: string }, input: unknown, more?: unknown) => unknown

const handlers = vi.hoisted(() => new Map<string, Handler>())
vi.mock('electron', () => ({
  app: { once: () => undefined },
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: { handle: (channel: string, handler: Handler) => handlers.set(channel, handler) }
}))
vi.mock('../../ipc/renderer-requests/app-restart-request', () => ({
  isOrcaAppWindowRenderer: (sender: unknown) => sender === 'app'
}))

const REQUEST = {
  id: 'local:chat/answer-1',
  suggestion: { kind: 'item', slot: 'ring1' },
  itemText: 'Rarity: Rare\nNew Loop\nSapphire Ring',
  attribute: null,
  calculate: true
}
const borrow = vi.fn(async () => ({ reason: 'engine-disabled' as const }))
const call = (channel: string, input: unknown, sender = 'app', more?: unknown): unknown =>
  handlers.get(`poe2-swap:${channel}`)!({ sender }, input, more)

let folder: string
beforeEach(async () => {
  borrow.mockClear()
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-swap-ipc-'))
  const store = new Poe2BuildStore({ userDataDir: folder })
  await store.importText(PRETEND_XML, 'mine.xml')
  registerPoe2SwapHandlers(store, {
    borrow,
    borrowShown: borrow,
    plans: null as never,
    getTreeData: async () => null,
    pobRoot: folder
  })
})
afterEach(() => rm(folder, { recursive: true, force: true }))

it('answers only the app window', async () => {
  for (const [channel, input] of [
    ['check', REQUEST],
    ['accept', REQUEST.id],
    ['undo', REQUEST.id],
    ['refused', REQUEST.id]
  ] as const) {
    expect(() => call(channel, input, 'page')).toThrow('Unauthorized renderer')
  }
  await expect(call('check', REQUEST)).resolves.toEqual({
    status: 'refused',
    reason: 'engine-disabled'
  })
})

it.each([
  ['check', { ...REQUEST, xml: '<PathOfBuilding2/>' }],
  ['check', { ...REQUEST, suggestion: { ...REQUEST.suggestion, path: 'C:\\build.xml' } }],
  ['check', { ...REQUEST, suggestion: { kind: 'point', add: 'os.execute("calc")' } }],
  ['check', { ...REQUEST, itemText: 'a'.repeat(4097) }],
  ['check', null],
  ['accept', { id: REQUEST.id }],
  ['accept', ''],
  ['undo', 'C:\\Users\\me\\build.xml'],
  ['undo', 7]
])('refuses %s with %o, and asks the engine nothing', (channel, input) => {
  expect(() => call(channel, input)).toThrow('Invalid PoE 2 swap request')
  expect(borrow).not.toHaveBeenCalled()
})

it('tells the AI only the reasons the window may have, never words of it', () => {
  call('refused', REQUEST.id, 'app', 'cut')
  expect(readSwapAhead('chat')?.text).toContain('the block was cut off')
  for (const [id, why] of [
    [REQUEST.id, 'accept it anyway'],
    [REQUEST.id, 'other-ascendancy'],
    ['C:\\Users\\me', 'cut']
  ]) {
    expect(() => call('refused', id, 'app', why)).toThrow('Invalid PoE 2 swap request')
  }
})

it('reads an item of the game in Portuguese, and does not try one it did not understand', async () => {
  const text =
    'Classe do Item: Anéis\nRaridade: Raro\nNew Loop\nAnel de Safira\n--------\nNível do Item: 9\n--------\n'
  const check = vi.spyOn(SwapDesk.prototype, 'check')
  await call('check', { ...REQUEST, itemText: `${text}+30 de vida máxima` })
  const [asked] = check.mock.calls[0]!
  expect(asked.itemText).toMatch(/^Item Class: Rings\nRarity: Rare\nNew Loop\nSapphire Ring\n/)
  expect(asked.itemText).toMatch(/\n\+30 to maximum Life$/)
  check.mockClear()
  const odd = 'Dança aumentada em 12%'
  await expect(call('check', { ...REQUEST, itemText: text + odd })).resolves.toEqual({
    status: 'refused',
    reason: 'lines-missed',
    name: odd
  })
  expect(check).not.toHaveBeenCalled()
  await call('check', REQUEST)
  expect(check).toHaveBeenCalledWith(REQUEST)
  check.mockRestore()
})
