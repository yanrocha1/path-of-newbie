import type * as FileSystem from 'node:fs/promises'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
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

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(),
  toApp: vi.fn(),
  /** A file another program holds: there, and it does not open. */
  held: null as string | null
}))
vi.mock('node:fs/promises', async (load) => {
  const real = await load<typeof FileSystem>()
  const readUnlessHeld = async (...asked: Parameters<typeof real.readFile>): Promise<unknown> => {
    if (asked[0] === mocks.held) {
      throw Object.assign(new Error('held by a test'), { code: 'EBUSY' })
    }
    return real.readFile(...asked)
  }
  return { ...real, readFile: readUnlessHeld }
})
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
const FILE = 'poe2-own-pieces.json'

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
  mocks.held = null
  await desk.setOn(false)
  vi.unstubAllEnvs()
  // The app of before `open()` may still be writing down what it read of the game.
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })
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
const names = ({ worn }: { readonly worn: readonly { readonly name: string | null }[] }) =>
  worn.map(({ name }) => name)
const now = async (): Promise<unknown[]> => {
  const pieces = await call('getPieces')
  return [pieces.whose, ...names(pieces)]
}
const idOf = (className: string): string =>
  desk.state().characters.find((one) => one.className === className)!.id
const pick = (className: string): Promise<LiveState> =>
  call('answer', { question: null, option: idOf(className) })

it('gives each character its own pieces, and finds them again when they come back', async () => {
  await follow()
  await wear('Monk Loop')
  log.level('Ana', 'Witch', 4).take('w3')
  await play()
  expect(await now()).toEqual(['character'])
  expect(heard).toHaveBeenLastCalledWith([])
  await wear('Witch Loop')
  // One undo is of the one being played, never of the other.
  await call('undoWear')
  expect(await now()).toEqual(['character'])
  await call('undoWear')
  await wear('Witch Band')
  log.level('Rui', 'Monk', 3).take('m2')
  await play()
  expect(await now()).toEqual(['character', 'Monk Loop'])
  expect(mocks.toApp.mock.lastCall?.[1]).toMatchObject({ character: idOf('monk'), everyone: 2 })
  expect(heard).toHaveBeenLastCalledWith([ring('Monk Loop')])
  await pick('witch')
  expect(await now()).toEqual(['character', 'Witch Band'])
  // And after the app is opened again.
  open()
  await vi.waitFor(async () => expect(await now()).toEqual(['character', 'Witch Band']))
})

it('passes the ring just kept to the other place, for who is on the screen and only to one like it', async () => {
  await follow()
  await wear('Old One')
  await wear('Old Two', 'Ring 2')
  await wear('New Loop')
  const right = (to: string, of = shown(), app = true): Promise<OwnPieces> => {
    const handler = mocks.handlers.get('poe2Live:rightPlace') as Handler
    const piece = { slot: 'Ring 1', text: ring('New Loop') }
    return handler({ app, sender: {} }, piece, to, of) as Promise<OwnPieces>
  }
  await expect(right('Helmet')).rejects.toThrow('invalid piece')
  await expect(right('Ring 2', shown(), false)).rejects.toThrow()
  expect(names(await right('Ring 2', idOf('witch')))).toEqual(['New Loop', 'Old Two'])
  expect(names(await right('Ring 2'))).toEqual(['Old One', 'New Loop'])
  expect(names(await call('undoWear'))).toEqual(['Old One', 'Old Two'])
})

it('goes on with the last one played when the game is opened, without asking', async () => {
  await follow()
  await wear('Monk Loop')
  log.entered()
  await play()
  expect(desk.state()).toMatchObject({ isSupposed: true, question: null })
  expect(await now()).toEqual(['character', 'Monk Loop'])
  expect((await wear('Next Loop')).character).toBe(idOf('monk'))
  expect(showApp).not.toHaveBeenCalled()
})

it('what they said to be empty is of that character, is kept, and ends when a piece is put there', async () => {
  await follow()
  await call('sayBare', ['Ring 1', 'Helmet'])
  expect((await call('getPieces')).bare).toEqual(['Ring 1', 'Helmet'])
  await pick('witch')
  expect((await call('getPieces')).bare).toBeUndefined()
  await pick('monk')
  expect((await wear('Monk Loop')).bare).toEqual(['Helmet'])
  await written()
  open()
  await vi.waitFor(async () => expect((await call('getPieces')).bare).toEqual(['Helmet']))
})

it('goes along when the game shows another, and back when the person says so', async () => {
  await follow()
  await wear('Monk Loop')
  const monk = idOf('monk')
  log.entered().level('Ana', 'Witch', 4)
  await play()
  expect(desk.state().switched).toMatchObject({ from: monk, to: idOf('witch') })
  expect(await now()).toEqual(['character'])
  await pick('monk')
  expect(desk.state().switched).toBeUndefined()
  expect(await now()).toEqual(['character', 'Monk Loop'])
  // Not again for what the game already said.
  await play()
  expect(await now()).toEqual(['character', 'Monk Loop'])
})

it('tells of the character played while the app was closed', async () => {
  await follow()
  log.entered().level('Ana', 'Witch', 4)
  await written()
  open()
  await vi.waitFor(() =>
    expect(desk.state().switched).toMatchObject({ from: idOf('monk'), to: idOf('witch') })
  )
})

it('passes on what was kept for the wrong one before the game showed the other', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T09:00:00') })
  try {
    await follow()
    await wear('Monk Loop')
    await wear('Monk Band', 'Ring 2')
    log.entered()
    await play()
    vi.setSystemTime(new Date('2026-12-02T09:00:00'))
    await wear('Lost Loop')
    log.level('Ana', 'Witch', 4)
    await play()
    const { strayed } = await call('getPieces')
    expect(strayed).toMatchObject({ from: idOf('monk'), to: idOf('witch') })
    expect(names(strayed!)).toEqual(['Lost Loop'])
    const all = { from: idOf('monk'), to: idOf('witch'), slot: null }
    const passed = await call('movePieces', all)
    expect(passed).toMatchObject({ strayed: null, character: idOf('witch') })
    expect(names(passed)).toEqual(['Lost Loop'])
    // Taking it back leaves everything as it was; passed again, the monk has what was there before.
    const back = await call('undoWear')
    expect(names(back)).toEqual([])
    expect(names(back.strayed!)).toEqual(['Lost Loop'])
    await call('movePieces', all)
    await pick('monk')
    expect(await now()).toEqual(['character', 'Monk Loop', 'Monk Band'])
  } finally {
    vi.useRealTimers()
  }
})

it('takes back what was passed on without losing what the other put on since', async () => {
  await follow()
  await wear('Monk Loop')
  const ids = { from: idOf('monk'), to: idOf('witch') }
  await call('movePieces', { ...ids, slot: 'Ring 1' })
  await wear('Monk Band')
  await wear('Monk Charm', 'Ring 2')
  await pick('witch')
  expect(names(await call('undoWear'))).toEqual([])
  await pick('monk')
  expect(await now()).toEqual(['character', 'Monk Band', 'Monk Charm'])
  // With nothing newer there, the piece itself comes back, also after the app is opened again.
  await call('takeOff', ['Ring 1'])
  await call('movePieces', { ...ids, slot: 'Ring 2' })
  await pick('witch')
  open()
  await vi.waitFor(async () => expect(await now()).toEqual(['character', 'Monk Charm']))
  await call('undoWear')
  await pick('monk')
  expect(await now()).toEqual(['character', 'Monk Charm'])
})

it('changes nothing when the game showed another character as they pressed', async () => {
  await follow()
  await wear('Monk Loop')
  const monk = shown()
  log.level('Ana', 'Witch', 4)
  await play()
  const late = [{ slot: 'Ring 1', text: ring('Late Loop') }]
  expect(await call('wear', late, true, monk)).toMatchObject({ worn: [], everyone: 1 })
  await wear('Witch Loop')
  await call('undoWear', undefined, true, monk)
  await call('takeOff', ['Ring 1'], true, monk)
  expect(await now()).toEqual(['character', 'Witch Loop'])
  for (const wrong of [3, {}]) {
    await expect(call('undoWear', undefined, true, wrong as never)).rejects.toThrow('Blocked')
  }
})

it('keeps the weapons of the second set with the one being played', async () => {
  const bow = (name: string): string =>
    `Item Class: Bows\nRarity: Rare\n${name}\nCrude Bow\n--------\n+55 to maximum Life`
  const arm = (name: string, slot: string, of = shown()): Promise<OwnPieces> =>
    call('wear', [{ slot, text: bow(name) }], true, of)
  await follow()
  await arm('Monk First', 'Weapon 1')
  await arm('Monk Second', 'Weapon 1 Swap')
  const monk = shown()
  log.level('Ana', 'Witch', 4)
  await play()
  // Pressed on the card of before the switch: it is for neither of them.
  expect((await arm('Late Bow', 'Weapon 1 Swap', monk)).worn).toEqual([])
  const { character, worn } = await arm('Witch Second', 'Weapon 1 Swap')
  expect(character).toBe(idOf('witch'))
  expect(worn).toMatchObject([{ slot: 'Weapon 1 Swap', name: 'Witch Second' }])
  expect(heard).toHaveBeenLastCalledWith([bow('Witch Second')])
  await pick('monk')
  expect(await now()).toEqual(['character', 'Monk First', 'Monk Second'])
  await pick('witch')
  await call('undoWear')
  expect(await now()).toEqual(['character'])
  await pick('monk')
  expect(await now()).toEqual(['character', 'Monk First', 'Monk Second'])
})

it('never writes over the pieces of all when their file does not open', async () => {
  await follow()
  await wear('Monk Loop')
  const file = path.join(root, FILE)
  const before = await readFile(file, 'utf8')
  // Never taken away and put back: whoever read in between would rightly find no pieces.
  mocks.held = file
  open()
  await vi.waitFor(() => expect(desk.who().is).toBe('character'))
  await expect(wear('Lost Loop')).rejects.toThrow('Not done')
  mocks.held = null
  expect(await readFile(file, 'utf8')).toBe(before)
  expect(await now()).toEqual(['character', 'Monk Loop'])
})

it('passes one piece by hand at any time, and only between characters it knows', async () => {
  await follow()
  await wear('Monk Loop')
  await wear('Witch Loop')
  const ids = { from: idOf('monk'), to: idOf('witch') }
  for (const wrong of [
    { ...ids, slot: 'Pocket' },
    { ...ids },
    { ...ids, to: ids.from, slot: 'Ring 1' },
    { ...ids, slot: 'Ring 1', path: 'C:' }
  ]) {
    await expect(call('movePieces', wrong)).rejects.toThrow('Blocked')
  }
  await expect(call('movePieces', { ...ids, slot: 'Ring 1' }, false)).rejects.toThrow('Blocked')
  await call('movePieces', { ...ids, to: 'nobody', slot: 'Ring 1' })
  // Nothing strayed: there is no "all of them".
  await call('movePieces', { ...ids, slot: null })
  expect(await now()).toEqual(['character', 'Witch Loop'])
  await call('movePieces', { ...ids, slot: 'Ring 1' })
  expect(await now()).toEqual(['character', 'Monk Loop'])
  await pick('witch')
  expect(await now()).toEqual(['character', 'Witch Loop'])
})

it('asks no one while there is only one character', async () => {
  log = pretendLog().opened().level('Ana', 'Witch', 2).take('w1').entered()
  await follow()
  await wear('Only Loop')
  expect(await now()).toEqual(['character', 'Only Loop'])
})

it('waits for the answer when a point goes with nobody there', async () => {
  await follow()
  await wear('Monk Loop')
  log.entered().take('w3')
  await play()
  const { question } = desk.state()
  expect(question?.isSwitch).toBe(true)
  expect(await now()).toEqual(['unsure'])
  const refused = await wear('Lost Loop')
  expect(refused).toMatchObject({ whose: 'unsure', worn: [], canUndo: false, everyone: 1 })
  expect(showApp).toHaveBeenCalledOnce()
  await call('undoWear')
  await call('takeOff', ['Ring 1'])
  expect(heard).toHaveBeenLastCalledWith([])
  await call('answer', { question: question!.id, option: question!.options[1]!.id })
  expect(await now()).toEqual(['character'])
})

/** Kept while the app did not follow the game. */
async function fromBefore(now: object, ...before: object[]): Promise<void> {
  await desk.setOn(false)
  await writeFile(path.join(root, FILE), JSON.stringify({ version: 1, now, before }))
  open()
}

it('loses nothing of version 0.3.0, and asks whose it is before using it', async () => {
  await fromBefore({ 'Ring 1': ring('Old Loop'), 'Ring 2': ring('Old Band') }, {})
  // Not following the game there is only one place, as before.
  expect(await now()).toEqual(['anyone', 'Old Loop', 'Old Band'])
  await follow()
  const asked = await call('getPieces')
  expect(asked).toMatchObject({ whose: 'character', worn: [], everyone: 2 })
  expect(names(asked.unclaimed!)).toEqual(['Old Loop', 'Old Band'])
  // What was said since then counts more than what comes from before.
  await pick('witch')
  await wear('New Loop')
  const { from, to } = { from: asked.unclaimed!.id, to: idOf('witch') }
  expect(names(await call('givePieces', { from, to }))).toEqual(['New Loop', 'Old Band'])
  expect((await call('getPieces')).unclaimed).toBeNull()
  // To the wrong one: taking it back asks again.
  const back = await call('undoWear')
  expect(names(back)).toEqual(['New Loop'])
  expect(names(back.unclaimed!)).toEqual(['Old Loop', 'Old Band'])
  await call('givePieces', { from, to: idOf('monk') })
  expect(await now()).toEqual(['character', 'New Loop'])
  await pick('monk')
  expect(await now()).toEqual(['character', 'Old Loop', 'Old Band'])
})

it('lets go of what is of none of them, and of nothing else', async () => {
  await fromBefore({ 'Ring 1': ring('Old Loop') })
  await follow()
  await wear('Monk Loop')
  const { unclaimed } = await call('getPieces')
  for (const wrong of [
    null,
    { from: unclaimed!.id },
    { from: 3, to: null },
    { from: unclaimed!.id, to: null, path: 'C:' }
  ]) {
    await expect(call('givePieces', wrong)).rejects.toThrow('Blocked')
  }
  await expect(call('givePieces', { from: '', to: null }, false)).rejects.toThrow('Blocked')
  await expect(call('forgetPieces', undefined, false)).rejects.toThrow('Blocked')
  expect((await call('givePieces', { from: '', to: 'nobody' })).unclaimed).not.toBeNull()
  expect((await call('givePieces', { from: 'other', to: null })).unclaimed).not.toBeNull()
  expect(await call('givePieces', { from: '', to: null })).toMatchObject({
    unclaimed: null,
    everyone: 1
  })
  expect(await now()).toEqual(['character', 'Monk Loop'])
})

it('keeps them when the game is no longer followed, and forgets all only when asked', async () => {
  await follow()
  await wear('Monk Loop')
  await desk.setOn(false)
  expect(await call('getPieces')).toMatchObject({ whose: 'anyone', worn: [], everyone: 1 })
  // Nothing of when the character began stays in the file.
  expect(await readFile(path.join(root, FILE), 'utf8')).not.toMatch(/2026\/|m1/)
  expect(await call('forgetPieces')).toMatchObject({ everyone: 0, canUndo: true })
  expect(await call('undoWear')).toMatchObject({ everyone: 1 })
  await follow()
  expect(await now()).toEqual(['character', 'Monk Loop'])
})
