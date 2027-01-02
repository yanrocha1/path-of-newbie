import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Poe2BuildStore } from '../build/build-store'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { registerPoe2PlanHandlers } from './plan-ipc'

type Handler = (event: { sender: string }, ...input: unknown[]) => unknown

const handlers = vi.hoisted(() => new Map<string, Handler>())
vi.mock('electron', () => ({
  app: { once: () => undefined },
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: { handle: (channel: string, handler: Handler) => handlers.set(channel, handler) }
}))
vi.mock('../../ipc/renderer-requests/app-restart-request', () => ({
  isOrcaAppWindowRenderer: (sender: unknown) => sender === 'app'
}))

const id = 'local:chat/answer-1'
const wanted = { kind: 'plan', goal: 'damage', anoint: false }
const optimize = vi.fn(
  async () => ({ status: 'not-calculated', reason: 'engine-disabled' }) as const
)
const call = (channel: string, input: readonly unknown[], sender = 'app'): unknown =>
  handlers.get(`poe2-plan:${channel}`)!({ sender }, ...input)

let folder: string
beforeEach(async () => {
  optimize.mockClear()
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-plan-ipc-'))
  const store = new Poe2BuildStore({ userDataDir: folder })
  await store.importText(PRETEND_XML, 'mine.xml')
  const service = { plans: { optimize }, borrowShown: async () => ({ reason: 'engine-disabled' }) }
  registerPoe2PlanHandlers(
    store,
    service as never,
    { behind: async () => [] } as never,
    async () => new Map()
  )
})
afterEach(() => rm(folder, { recursive: true, force: true }))

it('answers only the app window', async () => {
  for (const [channel, input] of [
    ['start', [{ id, wanted }]],
    ['cancel', [id]],
    ['get', [id]],
    ['accept', [id, 1]],
    ['undo', [id, 1]]
  ] as const) {
    expect(() => call(channel, input, 'page')).toThrow('Unauthorized renderer')
  }
  await expect(call('start', [{ id, wanted }])).resolves.toMatchObject({ status: 'working' })
  await vi.waitFor(
    async () =>
      expect(await call('get', [id])).toEqual({ status: 'stopped', reason: 'engine-disabled' }),
    15_000
  )
})

it.each([
  ['start', [{ id, wanted, xml: '<PathOfBuilding2/>' }]],
  ['start', [{ id, wanted: { ...wanted, goal: 'os.execute' } }]],
  ['start', [{ id, wanted: { ...wanted, budget: 9 } }]],
  ['start', [{ id: 'C:\\build.xml', wanted }]],
  ['start', [{ id, wanted }, 'more']],
  ['start', []],
  ['cancel', [{ id }]],
  ['get', ['']],
  ['accept', [id]],
  ['accept', [id, 0]],
  ['accept', [id, 1.5]],
  ['accept', [id, '1']],
  ['undo', [id, 101]],
  ['undo', [id, 1, 'more']]
])('refuses %s with %o, and searches nothing', (channel, input) => {
  expect(() => call(channel, input)).toThrow('Invalid PoE 2 plan request')
  expect(optimize).not.toHaveBeenCalled()
})
