import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import identity from '../../../shared/poe2/app-identity.json'
import { setMainHttpClient } from '../../network/http-client'
import { isBeyondSmallWindow, noteSmallWindow } from '../windows/small-windows'
import { registerPoe2GamePictures } from './game-pictures-ipc'
import { MOST_KEPT_BYTES } from './picture-store'
import { madeUpPng } from './picture-samples.test-support'

type Page = { who: 'app' | 'small' | 'other'; mainFrame: object; send: (...all: unknown[]) => void }
type Handler = (event: { sender: Page; senderFrame: object }, raw?: unknown) => Promise<unknown>

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(),
  folder: '',
  windows: [] as { webContents: unknown }[]
}))
vi.mock('electron', () => ({
  app: { getPath: () => mocks.folder },
  BrowserWindow: { getAllWindows: () => mocks.windows },
  ipcMain: { handle: (channel: string, handler: unknown) => mocks.handlers.set(channel, handler) }
}))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRenderer: ({ who }: Page) => who === 'app',
  isTrustedUIRendererMainFrame: ({ sender }: { sender: Page }) => sender.who === 'app'
}))
vi.mock('../windows/poe2-windows', () => ({
  glanceWindowOf: ({ who }: Page) => (who === 'small' ? 'second' : null)
}))

const page = (who: Page['who']): Page => ({ who, mainFrame: {}, send: vi.fn() })
const call = async (name: string, from: Page, raw?: unknown): Promise<unknown> =>
  (mocks.handlers.get(`poe2-pictures:${name}`) as Handler)(
    { sender: from, senderFrame: from.mainFrame },
    raw
  )
const send = vi.fn(async (_url: string) => new Response(new Uint8Array(madeUpPng())))

beforeEach(async () => {
  mocks.folder = await mkdtemp(path.join(tmpdir(), 'poe2-pictures-ipc-'))
  mocks.handlers.clear()
  mocks.windows = []
  send.mockClear()
  setMainHttpClient({ fetch: send, proxySession: () => null })
})
afterEach(async () => {
  setMainHttpClient(null)
  await rm(mocks.folder, { recursive: true, force: true })
})

it('uses neither the network nor the disk when the app opens', async () => {
  registerPoe2GamePictures()
  await new Promise((done) => setTimeout(done, 50))
  expect(send).not.toHaveBeenCalled()
  expect(await readdir(mocks.folder)).toEqual([])
})

it('answers nobody in a version of the app without the pictures', () => {
  registerPoe2GamePictures(false)
  expect(mocks.handlers.size).toBe(0)
  expect(identity.gamePictures).toBe(true)
})

it('gives a picture to the app and to the small windows, and to no other page', async () => {
  registerPoe2GamePictures()
  expect(await call('get', page('app'), 'gem:Fireball')).toMatch(/^data:image\/png;base64,/)
  expect(await call('get', page('small'), 'gem:Fireball')).toMatch(/^data:image\/png;base64,/)
  await expect(call('get', page('other'), 'gem:Fireball')).rejects.toThrow('only the app window')
  await expect(call('set-on', page('small'), false)).rejects.toThrow('only the app window')
  const small = page('small')
  noteSmallWindow(small)
  expect(isBeyondSmallWindow(small, 'poe2-pictures:get')).toBe(false)
  expect(isBeyondSmallWindow(small, 'poe2-pictures:set-on')).toBe(true)
})

it.each([
  'https://web.poecdn.com/a.png',
  'https://example.com/a.png',
  '../../secret',
  '',
  7,
  null,
  { url: 'https://example.com' },
  `gem:${'a'.repeat(200)}`
])('takes the name of a gem or piece, never %o', async (raw) => {
  registerPoe2GamePictures()
  await expect(call('get', page('app'), raw)).rejects.toThrow('unknown picture')
  expect(send).not.toHaveBeenCalled()
})

it('tells our windows, and only them, when the person turns it off', async () => {
  const [app, small, other] = [page('app'), page('small'), page('other')]
  mocks.windows = [app, small, other].map((webContents) => ({ webContents }))
  registerPoe2GamePictures()
  expect(await call('is-on', app)).toBe(true)
  await expect(call('set-on', app, 'no')).rejects.toThrow('invalid choice')
  await call('set-on', app, false)
  expect(app.send).toHaveBeenCalledWith('poe2-pictures:changed', false)
  expect(small.send).toHaveBeenCalledWith('poe2-pictures:changed', false)
  expect(other.send).not.toHaveBeenCalled()
  expect(await call('get', app, 'gem:Fireball')).toBeNull()
  expect(send).not.toHaveBeenCalled()
})

it('keeps at most 80 MB', () => {
  expect(MOST_KEPT_BYTES).toBe(80 * 1024 * 1024)
})
