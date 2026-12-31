import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { POE2_BUILD_CHANNELS, type Poe2BuildImportResult } from '../../../shared/poe2/build'
import { POE2_FOLLOW_CHANNELS, type FollowState } from '../../../shared/poe2/followed-build'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { registerPoe2BuildHandlers } from './build-ipc'

type Event = { app: boolean; sender: object }
type Handler = (event: Event, ...input: unknown[]) => unknown

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(),
  quit: [] as (() => void)[],
  home: '',
  picked: '',
  toApp: vi.fn(),
  isApp: true
}))
vi.mock('electron', () => ({
  app: {
    getPath: (name: string) => (name === 'userData' ? `${mocks.home}/data` : mocks.home),
    isPackaged: true,
    once: (_name: string, act: () => void) => mocks.quit.push(act)
  },
  BrowserWindow: { getAllWindows: () => [], fromWebContents: () => null },
  dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [mocks.picked] }) },
  ipcMain: { handle: (channel: string, handler: unknown) => mocks.handlers.set(channel, handler) },
  net: { isOnline: () => false }
}))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: ({ app }: Event) => app,
  sendToTrustedUIRenderer: mocks.toApp
}))
vi.mock('../../ipc/renderer-requests/app-restart-request', () => ({
  isOrcaAppWindowRenderer: () => mocks.isApp
}))
vi.mock('../game-files/allowed-folders', () => ({
  personFolders: () => ({ documents: [mocks.home] })
}))

const LATER = PRETEND_XML.replace('level="42"', 'level="55"')

async function call<T>(channel: string, input?: unknown, app = true): Promise<T> {
  return (await (mocks.handlers.get(channel) as Handler)({ app, sender: {} }, input)) as T
}
const state = (): Promise<FollowState> => call(POE2_FOLLOW_CHANNELS.get)
const builds = (): string => path.join(mocks.home, 'Path of Building (PoE2)', 'Builds')

beforeEach(async () => {
  mocks.isApp = true
  mocks.home = await mkdtemp(path.join(tmpdir(), 'poe2-build-ipc-'))
  await mkdir(path.join(mocks.home, 'data'))
  await mkdir(builds(), { recursive: true })
  mocks.picked = path.join(builds(), 'Mine.xml')
  await writeFile(mocks.picked, PRETEND_XML)
  registerPoe2BuildHandlers()
})
afterEach(async () => {
  mocks.quit.splice(0).forEach((act) => act())
  await state()
  await rm(mocks.home, { recursive: true, force: true })
})

it('follows a build picked from the list or by the person, and tells only its name', async () => {
  const [found] = await call<{ id: string }[]>(POE2_BUILD_CHANNELS.listFound)
  await call(POE2_BUILD_CHANNELS.importFound, found!.id)
  expect(await state()).toMatchObject({ on: true, file: 'Mine.xml', trouble: null, news: null })
  await call(POE2_BUILD_CHANNELS.clear)
  expect((await state()).file).toBeNull()
  await call(POE2_BUILD_CHANNELS.importFile)
  expect((await state()).file).toBe('Mine.xml')
  expect(JSON.stringify([await state(), mocks.toApp.mock.calls])).not.toContain('Builds')
})

it('reads a link the person picked, as before, and does not follow it', async () => {
  const link = path.join(mocks.home, 'link')
  await symlink(builds(), link, 'junction')
  mocks.picked = path.join(link, 'Mine.xml')
  expect(await call<Poe2BuildImportResult>(POE2_BUILD_CHANNELS.importFile)).toMatchObject({
    ok: true
  })
  expect(await state()).toMatchObject({ file: null, notFollowed: 'place' })
})

it('never tells the window a folder of this PC when the disk refuses', async () => {
  const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  await call(POE2_BUILD_CHANNELS.importFile)
  await mkdir(path.join(mocks.home, 'data', 'poe2-build-follow.json.tmp'))
  const refused = await call(POE2_FOLLOW_CHANNELS.setOn, false).catch(String)
  expect(refused).toContain('could not do this')
  expect(refused).not.toMatch(/[\\/]/)
  expect(said).toHaveBeenCalled()
  said.mockRestore()
})

it('answers only the app window, and only what it knows', async () => {
  for (const channel of ['get', 'setOn', 'readNow', 'take', 'keep'] as const) {
    await expect(call(POE2_FOLLOW_CHANNELS[channel], true, false)).rejects.toThrow('Blocked')
  }
  await expect(call(POE2_FOLLOW_CHANNELS.setOn, 'C:/other.xml')).rejects.toThrow('Blocked')
  await expect(call(POE2_FOLLOW_CHANNELS.take, { file: 'C:/other.xml' })).rejects.toThrow('Blocked')
  await expect(call(POE2_FOLLOW_CHANNELS.keep, 'x'.repeat(81))).rejects.toThrow('Blocked')
  await call(POE2_BUILD_CHANNELS.importFile)
  expect(await call(POE2_FOLLOW_CHANNELS.take, 'C:/other.xml')).toBe('stale')
})

const PLANNED = JSON.stringify({
  ascendancy: 'Witch3',
  skills: ['Metadata/Items/Gems/SkillGemContagion']
})
const drop = async (...input: unknown[]): Promise<Poe2BuildImportResult> =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What was registered above.
  (await (mocks.handlers.get(POE2_BUILD_CHANNELS.importDropped) as Handler)(
    { app: true, sender: {} },
    ...input
  )) as Poe2BuildImportResult

it('reads a dropped file by its name and text, keeps no place, and does not follow it', async () => {
  const result = await drop('C:\\Users\\somebody\\Invented.build', PLANNED)
  expect(result).toMatchObject({
    ok: true,
    build: {
      character: { ascendancy: 'Lich' },
      source: { kind: 'planner', fileName: 'Invented.build' }
    }
  })
  expect(JSON.stringify(result)).not.toContain('somebody')
  expect(await state()).toMatchObject({ file: null, notFollowed: 'planner' })
  await drop('Invented.xml', PRETEND_XML)
  expect(await state()).toMatchObject({ file: null, notFollowed: 'dropped' })
})

it.each([
  ['picked', () => call(POE2_BUILD_CHANNELS.importFile)],
  ['dropped', () => drop('Mine.xml', LATER)]
])(
  'keeps the build before whole when its file is %s with another build in it',
  async (_, again) => {
    type Kept = { id: string; level: number }
    const levels = async () =>
      (await call<Kept[]>(POE2_BUILD_CHANNELS.listKept)).map(({ level }) => level)
    await call(POE2_BUILD_CHANNELS.importFile)
    await call(POE2_FOLLOW_CHANNELS.setOn, false)
    await writeFile(mocks.picked, LATER)
    await again()
    expect(await levels()).toEqual([55, 42])
    const [, before] = await call<Kept[]>(POE2_BUILD_CHANNELS.listKept)
    await call(POE2_BUILD_CHANNELS.useKept, before!.id)
    await call(POE2_FOLLOW_CHANNELS.setOn, true)
    expect((await state()).file).toBeNull()
    // Saved again, it is of the new one: long enough for a look at it.
    await writeFile(mocks.picked, LATER.replace('level="55"', 'level="56"'))
    await new Promise((done) => setTimeout(done, 2500))
    expect((await state()).news).toBeNull()
    expect(await levels()).toEqual([42, 55])
  }
)

it('brings a file of the game’s planner picked by the person, and does not follow it', async () => {
  mocks.picked = path.join(builds(), 'Mine.xml')
  await writeFile(mocks.picked, PRETEND_XML)
  await call(POE2_BUILD_CHANNELS.importFile)
  expect((await state()).file).toBe('Mine.xml')
  mocks.picked = path.join(builds(), 'Invented.build')
  await writeFile(mocks.picked, PLANNED)
  expect(await call(POE2_BUILD_CHANNELS.importFile)).toMatchObject({
    ok: true,
    build: { source: { kind: 'planner' } }
  })
  expect(await state()).toMatchObject({ file: null, notFollowed: 'planner', trouble: null })
})

it.each([
  ['a shortcut', ['Invented.build.lnk', PLANNED], 'bad-file'],
  ['a name that is no text', [7, PLANNED], 'bad-file'],
  ['a text that is no text', ['Invented.build', { length: 3 }], 'bad-file'],
  ['an endless name', [`${'x'.repeat(300)}.build`, PLANNED], 'bad-file'],
  ['a broken file', ['Invented.build', '{"passives":'], 'bad-file'],
  ['another program’s file', ['Invented.xml', PLANNED], 'invalid-code'],
  ['a huge file', ['Invented.build', 'x'.repeat(2 * 1024 * 1024 + 1)], 'too-large']
])('refuses %s', async (_what, input, code) => {
  expect(await drop(...input)).toEqual({ ok: false, error: { code } })
})

it('reads a dropped file only for the app’s own window', async () => {
  mocks.isApp = false
  await expect(drop('Invented.build', PLANNED)).rejects.toThrow('Unauthorized')
})
