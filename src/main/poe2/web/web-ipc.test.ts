import { beforeEach, expect, it, vi } from 'vitest'
import { WEB_CHANNELS } from '../../../shared/poe2/web'

type Handler = (event: { sender: object }, ...args: unknown[]) => unknown
const handlers = new Map<string, Handler>()
const app = {}
const forgetSites = vi.fn(async () => true)
const answerQuestion = vi.fn()
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, handler: Handler) => void handlers.set(channel, handler) }
}))
vi.mock('../../ipc/renderer-requests/app-restart-request', () => ({
  isOrcaAppWindowRenderer: (sender: object) => sender === app
}))
vi.mock('./web-forget', () => ({ forgetSites }))
vi.mock('./web-questions', () => ({ answerQuestion }))
const pressedByPerson = vi.fn()
vi.mock('./trade-outside', () => ({ pressedByPerson }))

const { registerPoe2WebHandlers } = await import('./web-ipc')
registerPoe2WebHandlers()

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const ask = (sender: object, channel: string, ...args: unknown[]): unknown =>
  handlers.get(channel)?.({ sender }, ...args)

beforeEach(() => vi.clearAllMocks())

it('does what the app’s own window asks', async () => {
  ask(app, WEB_CHANNELS.answer, ID, 'yes')
  expect(answerQuestion).toHaveBeenCalledExactlyOnceWith(ID, 'yes')
  expect(await ask(app, WEB_CHANNELS.forgetSites)).toBe(true)
  ask(app, WEB_CHANNELS.pressed, 7)
  expect(pressedByPerson).toHaveBeenCalledExactlyOnceWith(7)
})

it('does nothing for anyone else', () => {
  expect(() => ask({}, WEB_CHANNELS.answer, ID, 'yes')).toThrow(/Unauthorized/)
  expect(() => ask({}, WEB_CHANNELS.forgetSites)).toThrow(/Unauthorized/)
  expect(() => ask({}, WEB_CHANNELS.pressed, 7)).toThrow(/Unauthorized/)
  expect(pressedByPerson).not.toHaveBeenCalled()
  expect(answerQuestion).not.toHaveBeenCalled()
  expect(forgetSites).not.toHaveBeenCalled()
})
