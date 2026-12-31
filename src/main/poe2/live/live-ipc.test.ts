import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { LiveState, OwnPieces } from '../../../shared/poe2/live'
import { parsePob2Xml } from '../build/pob-parser'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { storeOf } from '../build/kept-store.test-support'
import type { LiveDesk } from './live-desk-type'
import { registerPoe2Live } from './live-ipc'
import { TEST_GAME_FOLDER } from './log-places'
import { mayReadLog } from './log-places'
import { NO_ENGINE, pretendLog, PRETEND_POINTS } from './live-pretend.test-support'

type Handler = (event: { app: boolean; sender: object }, ...said: unknown[]) => Promise<unknown>

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(),
  toApp: vi.fn(),
  pick: vi.fn()
}))
vi.mock('electron', () => ({
  app: { getPath: () => path.join(tmpdir(), 'nobody'), isPackaged: false },
  BrowserWindow: { fromWebContents: () => null },
  dialog: { showOpenDialog: mocks.pick },
  ipcMain: { handle: (channel: string, handler: unknown) => mocks.handlers.set(channel, handler) }
}))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: ({ app }: { app: boolean }) => app,
  sendToTrustedUIRenderer: mocks.toApp
}))
vi.mock('./passive-points', async (load) => ({
  ...(await load<object>()),
  loadPassivePoints: async () => PRETEND_POINTS
}))
vi.mock('../../windows/windows-native-registry', () => ({
  loadWindowsNativeRegistry: () => {
    throw new Error('a test looked for the real game')
  }
}))

const call = <T = LiveState>(name: string, input?: unknown, app = true): Promise<T> =>
  (mocks.handlers.get(`poe2Live:${name}`) as Handler)(
    { app, sender: {} },
    ...(name === 'undoWear' ? [shown()] : [input, shown()])
  ) as Promise<T>

let root: string
let desk: LiveDesk
let live: ReturnType<typeof registerPoe2Live>
/** The character on the screen when it was pressed. */
const shown = (): string | null => {
  const who = desk.who()
  return who.is === 'character' ? who.key : null
}
let build: Poe2Build | null

const open = () =>
  registerPoe2Live(
    {
      getUserDataDir: () => root,
      shelf: { folderOf: () => root },
      ...storeOf(() => build),
      subscribe: () => () => {}
    },
    NO_ENGINE
  )

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-live-ipc-'))
  await mkdir(path.join(root, 'person'))
  vi.stubEnv('POE2_TEST_PERSON_HOME', path.join(root, 'person'))
  mocks.pick.mockReset()
  build = null
  live = open()
  desk = live.desk
})
afterEach(async () => {
  await desk.setOn(false)
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

async function game(...place: string[]): Promise<string> {
  const folder = path.join(root, ...place)
  await mkdir(path.join(folder, 'logs'), { recursive: true })
  const text = pretendLog().level('Ana', 'Witch', 2).take('w1').text()
  await writeFile(path.join(folder, 'logs', 'Client.txt'), text)
  return folder
}

it('answers only the app, and only what it knows', async () => {
  await expect(call('get', undefined, false)).rejects.toThrow('Blocked')
  await expect(call('setOn', true, false)).rejects.toThrow('Blocked')
  await expect(call('chooseFolder', undefined, false)).rejects.toThrow('Blocked')
  await expect(call('answer', { question: null, option: 'a' }, false)).rejects.toThrow('Blocked')
  await expect(call('setOn', 'yes')).rejects.toThrow('Blocked')
  await expect(call('setAi', true, false)).rejects.toThrow('Blocked')
  await expect(call('setAi', { ai: true })).rejects.toThrow('Blocked')
  await expect(call('correct', 40, false)).rejects.toThrow('Blocked')
  for (const wrong of [-1, 1.5, 9000, '40', undefined, { points: 40 }]) {
    await expect(call('correct', wrong)).rejects.toThrow('Blocked')
  }
  const click = { of: 'a', taken: true, points: [101] }
  await expect(call('mark', click, false)).rejects.toThrow('Blocked')
  await expect(call('undoMark', 'a', false)).rejects.toThrow('Blocked')
  await expect(call('undoMark', { of: 'a' })).rejects.toThrow('Blocked')
  for (const wrong of [
    { ...click, points: [] },
    { ...click, points: ['101'] },
    { ...click, taken: 1 },
    { ...click, path: 'C:' }
  ]) {
    await expect(call('mark', wrong)).rejects.toThrow('Blocked')
  }
  // Nothing to tell of while the log is not read.
  await call('setOn', false)
  expect(await call('setAi', true)).toMatchObject({ on: false, ai: 'unasked' })
  await expect(call('answer', { question: null, option: 'a', path: 'C:' })).rejects.toThrow(
    'Blocked'
  )
  expect(mocks.pick).not.toHaveBeenCalled()
  expect(await call('get')).toMatchObject({ on: false })
})

const SLOW = { timeout: 25_000 }

it('in a test launch reads only the invented game', async () => {
  await game('person', TEST_GAME_FOLDER)
  await call('setOn', true)
  // The first reading of all: on a busy computer it takes longer than the usual second.
  await vi.waitFor(async () => expect((await call('get')).character?.taken).toEqual([101]), SLOW)
  await vi.waitFor(
    () =>
      expect(mocks.toApp).toHaveBeenCalledWith(
        'poe2Live:changed',
        expect.objectContaining({ character: expect.objectContaining({ level: 2 }) })
      ),
    SLOW
  )
  expect((await call('correct', 9)).character).toMatchObject({ said: 9, taken: [101] })
  expect((await call('correct', null)).character).not.toHaveProperty('said')
  // Never where it is.
  expect(JSON.stringify(mocks.toApp.mock.calls)).not.toContain('Client.txt')
})

it('takes the folder from the system picker, and not one from outside in a test launch', async () => {
  await call('setOn', true)
  mocks.pick.mockResolvedValueOnce({ canceled: true, filePaths: [] })
  expect((await call('chooseFolder')).trouble).not.toBe('wrong-folder')
  mocks.pick.mockResolvedValueOnce({ canceled: false, filePaths: [await game('outside')] })
  expect((await call('chooseFolder')).trouble).toBe('wrong-folder')
  mocks.pick.mockResolvedValueOnce({ canceled: false, filePaths: [await game('person', 'mine')] })
  await call('chooseFolder')
  await vi.waitFor(async () => expect((await call('get')).character?.level).toBe(2))
})

const ring = (name: string): string =>
  `Item Class: Rings\nRarity: Rare\n${name}\nSapphire Ring\n--------\n+55 to maximum Life`

it('keeps the pieces the person said they wear, and takes a change back whole', async () => {
  await call('setOn', false)
  const wear = (pieces: unknown) => call<OwnPieces>('wear', pieces)
  expect(await call<OwnPieces>('getPieces')).toMatchObject({ worn: [], canUndo: false })
  await wear([{ slot: 'Ring 1', text: ring('First Loop') }])
  const both = [
    { slot: 'Ring 1', text: ring('Second Loop') },
    { slot: 'Ring 2', text: ring('Third Loop') }
  ]
  expect((await wear(both)).worn).toMatchObject([
    { slot: 'Ring 1', name: 'Second Loop', base: 'Sapphire Ring', kind: 'ring', rarity: 'rare' },
    { slot: 'Ring 2', name: 'Third Loop', base: 'Sapphire Ring', kind: 'ring', rarity: 'rare' }
  ])
  const back = await call<OwnPieces>('undoWear')
  expect(back).toMatchObject({
    worn: [{ slot: 'Ring 1', name: 'First Loop', kind: 'ring', rarity: 'rare' }],
    canUndo: true
  })
  expect(mocks.toApp.mock.lastCall?.[1]).toEqual(back)
  expect(await call<OwnPieces>('undoWear')).toMatchObject({ worn: [], canUndo: false })
  expect(await call<OwnPieces>('undoWear')).toMatchObject({ worn: [], canUndo: false })
})

it('lets go of what the other hand held when a weapon needs both', async () => {
  const item = (itemClass: string): string =>
    `Item Class: ${itemClass}\nRarity: Rare\nPretend ${itemClass}\nPretend Base\n--------\nx`
  const wear = async (slot: string, itemClass: string): Promise<string[]> => {
    const { worn } = await call<OwnPieces>('wear', [{ slot, text: item(itemClass) }])
    return worn.map((one) => one.name ?? '')
  }
  await wear('Weapon 1', 'Wands')
  expect(await wear('Weapon 2', 'Shields')).toEqual(['Pretend Wands', 'Pretend Shields'])
  await wear('Weapon 2 Swap', 'Foci')
  const left = ['Pretend Crossbows', 'Pretend Foci']
  expect(await wear('Weapon 1', 'Crossbows')).toEqual(left)
  expect((await call<OwnPieces>('undoWear')).worn).toHaveLength(3)
  expect(await wear('Weapon 1', 'Crossbows')).toEqual(left)
  expect(await wear('Weapon 2', 'Shields')).toEqual(['Pretend Shields', 'Pretend Foci'])
  await wear('Weapon 1', 'Bows')
  expect(await wear('Weapon 2', 'Quivers')).toContain('Pretend Bows')
  // One passive lets this weapon be held in one hand: the engine decides.
  await wear('Weapon 1', 'Two Hand Maces')
  expect(await wear('Weapon 2', 'Shields')).toContain('Pretend Two Hand Maces')
})

it('leaves a place to the build, and puts the piece back when asked', async () => {
  await call('wear', [
    { slot: 'Ring 1', text: ring('First Loop') },
    { slot: 'Ring 2', text: ring('Second Loop') }
  ])
  expect((await call<OwnPieces>('takeOff', ['Ring 2', 'Helmet'])).worn).toHaveLength(1)
  // Nothing of theirs was there: no change to take back.
  await call('takeOff', ['Boots'])
  expect((await call<OwnPieces>('undoWear')).worn).toHaveLength(2)
  for (const wrong of [[], ['Pocket'], ['Ring 1', 'Ring 1'], 'Ring 1']) {
    await expect(call('takeOff', wrong)).rejects.toThrow('Blocked')
  }
  await expect(call('takeOff', ['Ring 1'], false)).rejects.toThrow('Blocked')
})

it('refuses a piece in a place it does not go, and what is no piece', async () => {
  for (const wrong of [
    [],
    [{ slot: 'Helmet', text: ring('Loop') }],
    [{ slot: 'Ring 1', text: 'hello' }],
    [{ slot: 'Ring 1', text: 'Item Class: Rings\nhello' }],
    [{ slot: 'Ring 1', text: `${ring('Loop')}\n${'x'.repeat(100_000)}` }],
    [{ slot: 'Ring 1', text: ring('Loop'), path: 'C:' }],
    { slot: 'Ring 1', text: ring('Loop') }
  ]) {
    await expect(call('wear', wrong)).rejects.toThrow('Blocked')
  }
  await expect(call('wear', [{ slot: 'Ring 1', text: ring('Loop') }], false)).rejects.toThrow(
    'Blocked'
  )
  await expect(call('undoWear', undefined, false)).rejects.toThrow('Blocked')
  await expect(call('getPieces', undefined, false)).rejects.toThrow('Blocked')
  await expect(call('numbers', undefined, false)).rejects.toThrow('Blocked')
})

it('measures only somebody whose level and points are known', async () => {
  await call('setOn', false)
  const unknown = { status: 'not-calculated', reason: 'not-known' }
  expect(await call<unknown>('numbers')).toEqual(unknown)
  await game('person', TEST_GAME_FOLDER)
  await call('setOn', true)
  await vi.waitFor(async () => expect((await call('get')).character?.level).toBe(2))
  // Without a build there are no skills to measure them with.
  expect(await call<unknown>('numbers')).toEqual(unknown)
  build = parsePob2Xml(PRETEND_XML, { kind: 'code', importedAt: '' })
  expect(await call<unknown>('numbers')).toEqual({ ...unknown, reason: 'no-pieces' })
})

it('never tells the window where a file is, not even in an error', async () => {
  await call('setOn', false)
  await mkdir(path.join(root, 'poe2-own-pieces.json.tmp'))
  await mkdir(path.join(root, 'poe2-live.json.tmp'))
  try {
    for (const [name, input] of [
      ['wear', [{ slot: 'Ring 1', text: ring('Loop') }]],
      ['setOn', true]
    ] as const) {
      const error = await call(name, input).then(
        () => null,
        (failed: Error) => failed
      )
      expect(error?.message).toBe('Not done: EISDIR')
    }
  } finally {
    await rm(path.join(root, 'poe2-live.json.tmp'), { recursive: true })
  }
})

it('does not go to another PC for a log, even when what was kept says so', () => {
  expect(mayReadLog('\\\\server\\logs\\Client.txt', undefined)).toBe(false)
  expect(mayReadLog(path.join(root, 'Client.txt'), undefined)).toBe(true)
})

it('erases how the characters were with what the person has erased, and when it is off', async () => {
  const shots = path.join(root, 'poe2-character-shots.json')
  const write = () => writeFile(shots, '{"version":1,"characters":{}}')
  await write()
  expect(await live.forget()).toBe(true)
  expect(existsSync(shots)).toBe(false)
  // Also when the turning off itself fails half way.
  await call('setOn', true)
  await write()
  await mkdir(path.join(root, 'poe2-live-off.json'))
  await expect(call('setOn', false)).rejects.toThrow('Not done')
  await rm(path.join(root, 'poe2-live-off.json'), { recursive: true })
  expect(existsSync(shots)).toBe(false)
  // And when an erasing was cut short: the next opening finishes it.
  await call('setOn', false)
  await write()
  live = open()
  await vi.waitFor(() => expect(existsSync(shots)).toBe(false))
})
