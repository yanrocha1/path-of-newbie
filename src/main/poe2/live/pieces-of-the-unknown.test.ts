import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { LiveState, OwnPieces } from '../../../shared/poe2/live'
import { storeOf } from '../build/kept-store.test-support'
import type { LiveDesk } from './live-desk-type'
import type { LiveForCopied } from './live-for-copied'
import { registerPoe2Live } from './live-ipc'
import { TEST_GAME_FOLDER } from './log-places'
import { NO_ENGINE, pretendLog, PRETEND_POINTS } from './live-pretend.test-support'

type Handler = (event: { app: boolean; sender: object }, ...said: unknown[]) => Promise<unknown>

const mocks = vi.hoisted(() => ({ handlers: new Map<string, unknown>(), toApp: vi.fn() }))
vi.mock('electron', () => ({
  app: { getPath: () => path.join(tmpdir(), 'nobody'), isPackaged: false },
  BrowserWindow: { fromWebContents: () => null },
  dialog: {},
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

const call = <T = OwnPieces>(name: string, input?: unknown, app = true, of = shown()) =>
  (mocks.handlers.get(`poe2Live:${name}`) as Handler)(
    { app, sender: {} },
    ...(name === 'undoWear' ? [of] : [input, of])
  ) as Promise<T>

const showApp = vi.fn()
const heard = vi.fn()
let root: string
let desk: LiveDesk
/** The character on the screen when it was pressed. */
const shown = (): string | null => {
  const who = desk.who()
  return who.is === 'character' ? who.key : null
}
let copied: LiveForCopied
let log: ReturnType<typeof pretendLog>

function open(): void {
  ;({ desk, copied } = registerPoe2Live(
    {
      getUserDataDir: () => root,
      shelf: { folderOf: () => root },
      ...storeOf(() => null),
      subscribe: () => () => {}
    },
    NO_ENGINE,
    showApp
  ))
  copied.onPieces(heard)
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-pieces-'))
  await mkdir(path.join(root, 'person', TEST_GAME_FOLDER, 'logs'), { recursive: true })
  vi.stubEnv('POE2_TEST_PERSON_HOME', path.join(root, 'person'))
  vi.clearAllMocks()
  // Two characters, the monk played last.
  log = pretendLog().opened().level('Ana', 'Witch', 2).take('w1').level('Ana', 'Witch', 3)
  log.take('w2').entered().level('Rui', 'Monk', 2).take('m1')
  open()
})
afterEach(async () => {
  await desk.setOn(false)
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

/** The game wrote what it has, and the app read it. */
const written = (): Promise<void> =>
  writeFile(path.join(root, 'person', TEST_GAME_FOLDER, 'logs', 'Client.txt'), log.text())
async function play(): Promise<void> {
  await written()
  await desk.look()
}
async function follow(): Promise<void> {
  await written()
  await call('setOn', true)
  await desk.look()
}
const ring = (name: string): string =>
  `Item Class: Rings\nRarity: Rare\n${name}\nSapphire Ring\n--------\n+55 to maximum Life`
const wear = (name: string, slot = 'Ring 1'): Promise<OwnPieces> =>
  call('wear', [{ slot, text: ring(name) }])
const names = ({ worn }: Pick<OwnPieces, 'worn'>) => worn.map(({ name }) => name)
const now = async (): Promise<unknown[]> => {
  const pieces = await call('getPieces')
  return [pieces.whose, ...names(pieces)]
}
const idOf = (className: string): string =>
  desk.state().characters.find((one) => one.className === className)!.id
const pick = (className: string): Promise<LiveState> =>
  call('answer', { question: null, option: idOf(className) })

/** The log was erased: neither of the two is told from the first point. */
async function followOld(): Promise<void> {
  log = pretendLog().opened().level('Ana', 'Witch', 40).take('w4')
  log.level('Ana', 'Witch', 41).take('w5').level('Ana', 'Witch', 42).take('w6')
  await follow()
  await wear('Ana Loop')
}

it('never uses the pieces of one for another the log had not told of', async () => {
  await followOld()
  log.entered().level('Rui', 'Monk', 60).take('m5')
  await play()
  const { question } = desk.state()
  expect(question).toMatchObject({
    isSwitch: true,
    options: [
      { className: 'witch', level: 42 },
      { className: 'monk', level: 60 }
    ]
  })
  expect(await now()).toEqual(['unsure'])
  // Not settled by more of the same: it may still be a friend.
  log.level('Rui', 'Monk', 61).take('m6').level('Rui', 'Monk', 62).take('m7')
  await play()
  expect(await now()).toEqual(['unsure'])
  await call('answer', { question: question!.id, option: question!.options[1]!.id })
  expect(await now()).toEqual(['character'])
  expect(desk.state()).toMatchObject({ question: null, className: 'monk' })
  await wear('Rui Loop')
  log.level('Ana', 'Witch', 43)
  await play()
  expect(await now()).toEqual(['character', 'Ana Loop'])
  log.entered().level('Rui', 'Monk', 63).take('m8')
  await play()
  expect(desk.state().question).toBeNull()
  expect(await now()).toEqual(['character', 'Rui Loop'])
})

it('asks of a friend only once', async () => {
  await followOld()
  log.entered().level('Rui', 'Monk', 60).take('w8')
  await play()
  const { question } = desk.state()
  await call('answer', { question: question!.id, option: question!.options[0]!.id })
  expect(await now()).toEqual(['character', 'Ana Loop'])
  for (const level of [61, 62]) {
    log
      .entered()
      .level('Rui', 'Monk', level)
      .take(`w${level - 60}`)
    await play()
    expect(desk.state()).toMatchObject({ question: null, character: { level: 42 } })
    expect(await now()).toEqual(['character', 'Ana Loop'])
  }
})

it('goes by what the game tells after the person chose another by hand', async () => {
  await follow()
  await wear('Monk Loop')
  await pick('witch')
  // A level alone may be a friend's.
  log.level('Rui', 'Monk', 3)
  await play()
  expect(await now()).toEqual(['character'])
  log.take('m2').level('Rui', 'Monk', 4).take('m3')
  await play()
  expect(await now()).toEqual(['character', 'Monk Loop'])
  expect(desk.state()).toMatchObject({ character: { level: 4 }, switched: { to: idOf('monk') } })
  // Chosen again, it counts again, also after the game and the app are opened.
  await pick('witch')
  log.entered()
  await play()
  open()
  await vi.waitFor(async () => expect(await now()).toEqual(['character']))
  expect(desk.state()).toMatchObject({ className: 'witch', isSupposed: true })
})

it('does the same between two the log tells only in part', async () => {
  await followOld()
  log.entered().level('Rui', 'Monk', 60).take('m5')
  await play()
  const { question } = desk.state()
  await call('answer', { question: question!.id, option: question!.options[1]!.id })
  log.level('Rui', 'Monk', 61).take('m6')
  await play()
  await wear('Rui Loop')
  await pick('witch')
  expect(await now()).toEqual(['character', 'Ana Loop'])
  log.level('Rui', 'Monk', 62).take('m7')
  await play()
  expect(await now()).toEqual(['character', 'Rui Loop'])
})

it('starts with no pieces when a deleted character is made again with the same name', async () => {
  await followOld()
  log.entered().level('Ana', 'Witch', 2).take('w1')
  await play()
  expect((await now()).slice(1)).toEqual([])
})

it('never gives them to somebody new while the question waits', async () => {
  await followOld()
  log.entered().level('Rui', 'Monk', 2).take('m1')
  await play()
  await wear('Rui Loop')
  log.entered().giveBack('m9')
  for (const at of [2, 3, 4, 5, 6, 7]) {
    log.level('Bia', 'Monk', 60 + at).take(`m${at}`)
    await play()
    expect(await now()).toEqual(['unsure'])
  }
  // Of the two there were it is neither, and that can be said.
  const { question } = desk.state()
  expect(question!.options).toHaveLength(3)
  await call('answer', { question: question!.id, option: question!.options[2]!.id })
  expect(await now()).toEqual(['character'])
  expect(desk.state().character).toMatchObject({ level: 67 })
})

it('asks about one seen before as that one, and not as one more', async () => {
  await followOld()
  log.entered().level('Rui', 'Monk', 60).take('m5')
  await play()
  const { question } = desk.state()
  await call('answer', { question: question!.id, option: question!.options[1]!.id })
  await wear('Rui Loop')
  log.entered().level('Ana', 'Witch', 43).take('w7')
  log.entered().level('Rui', 'Monk', 61).take('m6')
  await play()
  const { question: again } = desk.state()
  expect(again!.options).toHaveLength(2)
  await call('answer', { question: again!.id, option: again!.options[1]!.id })
  expect(await now()).toEqual(['character', 'Rui Loop'])
})
