import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { deflateSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { headOfItem } from '../../../shared/poe2/copied-item'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { Poe2BuildStore } from '../build/build-store'
import { createCopiedItemDesk } from '../copied-item/copied-item-desk'
import type { DressedBuild } from '../engine/pob-engine-loan'
import { readLiveAhead } from './live-ahead'
import type { LiveDesk } from './live-desk-type'
import type { LiveForCopied } from './live-for-copied'
import { registerPoe2Live } from './live-ipc'
import { TEST_GAME_FOLDER } from './log-places'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'

const mocks = vi.hoisted(() => ({ handlers: new Map<string, unknown>(), folder: '' }))
vi.mock('electron', () => ({
  app: { getPath: () => path.join(tmpdir(), 'nobody'), isPackaged: false },
  BrowserWindow: { fromWebContents: () => null },
  dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [mocks.folder] }) },
  ipcMain: { handle: (channel: string, handler: unknown) => mocks.handlers.set(channel, handler) }
}))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: () => true,
  sendToTrustedUIRenderer: () => {}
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

const xmlOf = (className: string, ascendancy: string, level: number): string =>
  `<PathOfBuilding2><Build level="${level}" targetVersion="0_1" className="${className}" ascendClassName="${ascendancy}" mainSocketGroup="1"/><Tree activeSpec="1"><Spec title="A" treeVersion="1_0" nodes="${className === 'Monk' ? '2,201,202' : '1,101,102'}"/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`
const encodePob = (xml: string): string =>
  deflateSync(Buffer.from(xml)).toString('base64').replaceAll('+', '-').replaceAll('/', '_')
const LICH = xmlOf('Witch', 'Lich', 90)
/** What the campaign gives everybody, which who is in the maps has. */
const FIXED = '34570,46213,17386,49308,49123,14354,9654,48343,55625'
const LICH_TWO = xmlOf('Witch', 'Lich', 91)
const MONK = xmlOf('Monk', 'Invoker', 12)

const node = (id: number, name: string, kind = 'small') =>
  [String(id), { id, x: 0, y: 0, kind, name, stats: [], edges: [] }] as const
const TREE = {
  schemaVersion: 1,
  version: '1_0',
  source: '',
  bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  nodes: Object.fromEntries([
    node(1, 'WITCH', 'class-start'),
    node(101, 'Small One'),
    node(102, 'Big One', 'notable')
  ])
} as unknown as Poe2CompactTree

const wandOf = (name: string, level: number): string =>
  `Item Class: Wands\nRarity: Rare\n${name}\nBone Wand\n--------\nRequires: Level ${level}, 80 Int\n--------\n+4 to Level of all Chaos Spell Skills`
const wand = (level: number, name = 'Doom Song'): string => wandOf(name, level)

let root: string
let store: Poe2BuildStore
let desk: LiveDesk
let copied: LiveForCopied
let service: Parameters<typeof registerPoe2Live>[1]
let log: ReturnType<typeof pretendLog>
/** Every build the engine was given, and what it does when it is asked. */
let loaded: string[]
/** The level each phase was asked with. */
let atLevels: (number | undefined)[]
let whileMeasuring: () => Promise<void>
/** Every piece the person wears put on them in the engine. */
let swapped: string[]
let wishes: ReturnType<typeof registerPoe2Live>['wishes']
let session: ReturnType<typeof registerPoe2Live>['session']

const engine = {
  loadBuild: async (xml: string) => void loaded.push(xml),
  selectPhase: async (phase: { level?: number }) => void atLevels.push(phase.level),
  swapItem: async ({ slot, raw }: { slot: string; raw: string }) => ({
    data: { stats: null, put: swapped.push(`${slot}: ${headOfItem(raw).name}`) }
  }),
  swapItems: (pieces: readonly { slot: string; raw: string }[]): Promise<object> =>
    Promise.all(pieces.map(engine.swapItem)).then(() => ({ stats: null, unread: [] })),
  fitAttributes: vi.fn(),
  read: async () => {
    await whileMeasuring()
    return { judged: {} }
  }
}
const judge = (text: string) => copied.judge(text, new AbortController().signal, headOfItem(text))
const MY_WAND = wandOf('My Song', 1)
/** What copying it twice does: kept for whoever is in play. */
const wear = (text = MY_WAND) => copied.wear(text, headOfItem(text), null, true)
const written = (): Promise<void> =>
  writeFile(path.join(root, 'person', TEST_GAME_FOLDER, 'logs', 'Client.txt'), log.text())
async function follow(): Promise<void> {
  // On from the start, it may have looked before there was a log.
  await desk.setOn(false)
  await written()
  await desk.setOn(true)
  await desk.look()
}
const characterOf = (level: number): string =>
  desk.state().characters.find((one) => one.level === level)!.id
const keptId = async (level: number): Promise<string> =>
  (await store.listKept()).find((one) => one.level === level)!.id

async function putIn({ open, dress }: DressedBuild<unknown>): Promise<unknown> {
  await open(engine as never, (await store.getSaved())!.xml!)
  return dress(engine as never)
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-two-characters-'))
  await mkdir(path.join(root, 'person', TEST_GAME_FOLDER, 'logs'), { recursive: true })
  vi.stubEnv('POE2_TEST_PERSON_HOME', path.join(root, 'person'))
  loaded = []
  atLevels = []
  swapped = []
  whileMeasuring = async () => {}
  log = pretendLog()
  store = new Poe2BuildStore({ userDataDir: root })
  await store.importText(LICH, 'Lich.xml')
  await store.importText(MONK, 'Monk.xml')
  const lend = (async (loan: (one: unknown, xml: string, isAwaited: () => boolean) => unknown) =>
    loan(engine, (await store.getSaved())!.xml!, () => false)) as never
  service = {
    borrowAside: lend,
    borrowShown: lend,
    hurryAside: () => {},
    prepareAs: async () => {},
    borrowAs: (async (
      dressed: DressedBuild<unknown>,
      _signal: AbortSignal,
      loan: (one: unknown, found: unknown) => unknown
    ) => loan(engine, await putIn(dressed))) as never,
    readAs: (async (dressed: DressedBuild<unknown>) => {
      await putIn(dressed)
      return { status: 'calculated', values: { status: 'good', wishes: [] } }
    }) as never,
    readAside: async () => ({ status: 'not-calculated', reason: 'low-memory' }),
    getTreeData: async () => TREE
  }
  ;({ desk, copied, wishes, session } = registerPoe2Live(store, service))
})
afterEach(async () => {
  await desk.setOn(false)
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

it('judges for the character in play with its own build, though another one is open', async () => {
  log
    .level('Rui', 'Monk', 2)
    .take('m1')
    .entered()
    .level('Ana', 'Witch', 2)
    .take('w1')
    .level('Ana', 'Lich', 92)
  await follow()
  await wear()
  const found = await judge(wand(70))
  expect(found.of).toEqual({ is: 'character', className: 'lich', level: 92 })
  expect(found.build?.character.className).toBe('Witch')
  expect(found.reading?.status).toBe('calculated')
  // With the points the character has, and not all of the guide's.
  expect(loaded).toEqual([LICH.replace('1,101,102', `1,101,${FIXED}`)])
  // The screens stay as they were.
  expect((await store.getCurrent())?.character.className).toBe('Monk')
})

it('gives the filter of the game the build being played, and measures the piece worn in it', async () => {
  log
    .level('Rui', 'Monk', 2)
    .take('m1')
    .entered()
    .level('Ana', 'Witch', 2)
    .take('w1')
    .level('Ana', 'Lich', 92)
  await follow()
  const changed = vi.fn()
  session.onChanged(changed)
  await wear()
  expect(changed).toHaveBeenCalled()
  const person = await session.person()
  expect(person).toMatchObject({ character: characterOf(92), level: 92, itemSetId: '1' })
  expect(person?.build.character.className).toBe('Witch')
  expect(person?.worn.map(({ slot }) => slot)).toEqual(['Weapon 1'])
  expect(await session.measure('Weapon 1', 92, new AbortController().signal)).toBe('good')
  expect(loaded.at(-1)).toContain('className="Witch"')
})

it('tries again by itself a build that did not open once', async () => {
  const open = vi.spyOn(store, 'openKept').mockResolvedValue(null)
  log
    .level('Rui', 'Monk', 2)
    .take('m1')
    .entered()
    .level('Ana', 'Witch', 2)
    .take('w1')
    .level('Ana', 'Lich', 92)
  await follow()
  expect((await judge(wand(70))).build).toBeNull()
  open.mockRestore()
  const told = vi.fn()
  copied.onPlayed(told)
  await vi.waitFor(() => expect(told).toHaveBeenCalledOnce(), 4500)
  expect((await judge(wand(70))).build?.character.className).toBe('Witch')
})

it('leaves the open build to the engine as it is, and names it when nobody is followed', async () => {
  const found = await judge(wand(70))
  expect(found).toMatchObject({ of: { is: 'build', name: 'Monk', className: 'Monk' } })
  expect(found.reading).toBeUndefined()
  expect(loaded).toEqual([])
})

it('sees by the item that the game was opened with the other character', async () => {
  log.level('Ana', 'Lich', 92).take('w1').level('Rui', 'Monk', 2).take('m1').opened().entered()
  await follow()
  expect(desk.state()).toMatchObject({ className: 'monk', isSupposed: true })
  const found = await judge(wand(70))
  expect(found.of).toMatchObject({ className: 'lich', level: 92 })
  expect(found.build?.character.className).toBe('Witch')
  expect(desk.state().className).toBe('lich')
})

/** The card of what is copied, over this same person. */
const cardDesk = () => {
  const cards = createCopiedItemDesk({
    judge: async (text, signal, head) => ({
      reading: null,
      ...(await copied.judge(text, signal, head))
    }),
    build: () => store.getCurrent(),
    inEnglish: async (text) => ({ text, missed: [] }),
    wear: copied.wear,
    changed: () => {}
  })
  copied.onPlayed(cards.playedChanged)
  copied.onPieces(cards.piecesChanged)
  return cards
}

it('stays with who the game showed after the item was answered', async () => {
  log
    .level('Rui', 'Monk', 2)
    .take('m1')
    .entered()
    .level('Ana', 'Witch', 2)
    .take('w1')
    .level('Ana', 'Lich', 92)
  await follow()
  const cards = cardDesk()
  cards.take(wand(70))
  await vi.waitFor(() => expect(cards.card()?.result?.of).toMatchObject({ level: 92 }))
  log.level('Rui', 'Monk', 3).take('m2')
  await written()
  await desk.look()
  await vi.waitFor(() => expect(cards.card()?.result?.of).toMatchObject({ level: 3 }))
  expect(desk.state().className).toBe('monk')
  cards.clear()
})

it('learns nothing of who is in play from an item copied out of the game', async () => {
  log.level('Ana', 'Lich', 92).take('w1').level('Rui', 'Monk', 2).take('m1')
  await follow()
  const cards = cardDesk()
  cards.take(wand(70), false)
  await vi.waitFor(() => expect(cards.card()?.result?.of).toMatchObject({ level: 2 }))
  expect(desk.state().className).toBe('monk')
  cards.clear()
})

it('takes the word of the person for a character the game never told of', async () => {
  log.level('Rui', 'Monk', 2).take('m1')
  await follow()
  expect(await judge(wand(70))).toMatchObject({ why: 'which-character', of: null })
  const playing = mocks.handlers.get('poe2Live:playing') as (...all: unknown[]) => Promise<unknown>
  await expect(playing({}, 'not-one-of-them')).rejects.toThrow('Blocked')
  await playing({}, await keptId(90))
  const found = await judge(wand(70))
  expect(found.of).toEqual({ is: 'character', className: 'lich', level: null })
  expect(found.build?.character.className).toBe('Witch')
  // The game shows the other one: what was said is over.
  log.level('Rui', 'Monk', 3).take('m2')
  await written()
  expect((await judge(wand(1))).of).toMatchObject({ className: 'monk', level: 3 })
})

it('answers for the character shown when the person says it is that one, and asks no more', async () => {
  // It levelled where the app did not see it.
  log.level('Rui', 'Monk', 2).take('m1')
  await follow()
  const cards = cardDesk()
  cards.take(wand(70))
  await vi.waitFor(() => expect(cards.card()?.result?.why).toBe('which-character'))
  const playing = mocks.handlers.get('poe2Live:playing') as (...all: unknown[]) => Promise<unknown>
  await playing({}, await keptId(12))
  await vi.waitFor(() =>
    expect(cards.card()?.result).toMatchObject({ of: { className: 'monk', level: 2 } })
  )
  expect(cards.card()?.result?.why).not.toBe('which-character')
  expect((await judge(wand(71, 'Next Song'))).of).toMatchObject({ className: 'monk', level: 2 })
  cards.clear()
})

it('still sees by the item who came in after the build of the one shown was only opened', async () => {
  log.level('Ana', 'Lich', 92).take('w1').level('Rui', 'Monk', 2).take('m1')
  await follow()
  await desk.playing(await keptId(12), await store.listKept(), 'used')
  expect((await judge(wand(70))).of).toMatchObject({ className: 'lich', level: 92 })
})

describe('a Lich standing still after a Mercenary of level 2', () => {
  const merc = async (): Promise<string> => {
    await store.importText(xmlOf('Mercenary', 'Witchhunter', 80), 'Merc.xml')
    return keptId(80)
  }
  const switchTo = async (level: number): Promise<void> => {
    await store.use(await keptId(level))
    // Whoever hears of it asks the desk, which does one thing at a time.
    await vi.waitFor(async () => {
      await desk.look()
      expect((await judge(wand(1))).build?.character.level).toBe(level)
    })
  }
  const nextTold = async (): Promise<string | undefined> => (await readLiveAhead(root))?.character
  const numbers = (): Promise<unknown> =>
    (mocks.handlers.get('poe2Live:numbers') as (event: unknown) => Promise<unknown>)({})

  beforeEach(async () => {
    await writeFile(
      path.join(root, 'app-preferences.json'),
      '{"character":"build","build":"its key"}'
    )
    await merc()
  })

  it('goes on with the Lich it knows, from the build put on the screens to the next line', async () => {
    log.level('Ana', 'Witch', 2).take('w1').level('Ana', 'Lich', 92)
    log.entered().level('Rui', 'Mercenary', 2).take('r1')
    await follow()
    expect((await judge(wand(1))).of).toMatchObject({ className: 'mercenary', level: 2 })
    await switchTo(90)
    expect(desk.state()).toMatchObject({ className: 'lich', character: { level: 92 } })
    expect((await judge(wand(1))).of).toEqual({ is: 'character', className: 'lich', level: 92 })
    expect(await nextTold()).toContain('"level":92')
    const wear = mocks.handlers.get('poe2Live:wear') as (...all: unknown[]) => Promise<unknown>
    await wear({}, [{ slot: 'Weapon 1', text: wand(1) }], characterOf(92))
    loaded = []
    atLevels = []
    // The pretend engine measures nothing: what counts is whom it was given.
    await numbers().catch(() => null)
    expect(atLevels[0]).toBe(92)
    expect(loaded[0]).toMatch(new RegExp(`ascendClassName="Lich".*nodes="1,101,${FIXED}"`))
    // Opening the game, and who levels up beside the person, show nobody else.
    log.opened().entered().level('Eva', 'Huntress', 30)
    await written()
    await desk.look()
    expect((await judge(wand(1))).of).toMatchObject({ className: 'lich', level: 92 })
    log.level('Rui', 'Mercenary', 3).take('r2')
    await written()
    await desk.look()
    expect((await judge(wand(1))).of).toMatchObject({ className: 'mercenary', level: 3 })
    expect(await nextTold()).toContain('"level":3')
  })

  it('goes by the build alone when the game never told of the Lich, also after the app is opened again', async () => {
    log.level('Rui', 'Mercenary', 2).take('r1')
    await follow()
    await switchTo(90)
    const lich = { is: 'character', className: 'lich', level: null }
    expect((await judge(wand(1))).of).toEqual(lich)
    expect(desk.state().character).toBeNull()
    expect((await readLiveAhead(root))?.character).toContain('"ascendancy":"lich"')
    const again = registerPoe2Live(store, service)
    await vi.waitFor(async () => {
      await again.desk.look()
      expect(again.desk.state().saidBuild).toBe(await keptId(90))
    })
    log.opened().entered().level('Eva', 'Huntress', 30)
    await written()
    await desk.look()
    expect((await judge(wand(1))).of).toEqual(lich)
    log.level('Rui', 'Mercenary', 3)
    await written()
    await desk.look()
    expect((await judge(wand(1))).of).toMatchObject({ className: 'mercenary', level: 3 })
  })

  it('keeps what is copied twice for the build chosen by hand, until the game shows its character', async () => {
    log.level('Rui', 'Mercenary', 2).take('r1')
    await follow()
    await wear(wand(1, 'Of Rui'))
    await switchTo(90)
    expect(await judge(wand(1))).toMatchObject({ kept: [] })
    expect(await wear()).toMatchObject({ is: 'kept', slot: 'Weapon 1', instead: [] })
    const pieces = mocks.handlers.get('poe2Live:getPieces') as (event: unknown) => Promise<unknown>
    const ofLich = { whose: 'character', worn: [{ name: 'My Song' }], unclaimed: null }
    expect(await pieces({})).toMatchObject(ofLich)
    // Playing the other one in between asks nothing and mixes nothing.
    await switchTo(80)
    expect(await pieces({})).toMatchObject({ worn: [{ name: 'Of Rui' }], unclaimed: null })
    log.level('Ana', 'Witch', 2).take('w1').level('Ana', 'Lich', 92)
    await written()
    await desk.look()
    await vi.waitFor(async () =>
      expect(await pieces({})).toMatchObject({ ...ofLich, character: characterOf(92) })
    )
  })

  it('goes back to the Mercenary with its build, and tries another build with the same character', async () => {
    log.level('Rui', 'Mercenary', 2).take('r1')
    await follow()
    await switchTo(90)
    await switchTo(80)
    expect((await judge(wand(1))).of).toMatchObject({ className: 'mercenary', level: 2 })
    expect(desk.state().saidBuild).toBeUndefined()
    await store.importText(xmlOf('Mercenary', 'Witchhunter', 30), 'Leveling.xml')
    await store.edits.linkCharacter(characterOf(2), await keptId(80))
    await switchTo(30)
    expect((await judge(wand(1))).of).toMatchObject({ className: 'mercenary', level: 2 })
    // The same character, one level later, is nobody else.
    log.level('Rui', 'Mercenary', 3).take('r2')
    await written()
    await desk.look()
    const found = await judge(wand(1))
    expect(found.of).toMatchObject({ level: 3 })
    expect(found.build?.character.level).toBe(30)
  })
})

describe('a build just brought, with the Mercenary of level 2 in the game', () => {
  const ways: [string, () => Promise<unknown>][] = [
    ['a code', () => store.importCode(LICH)],
    ['a link', () => store.importLink('https://pobb.in/abcDEF123')],
    ['a file', () => store.importFile(path.join(root, 'Lich.xml'))],
    ['the guide beside', () => store.importText(LICH, 'Lich.xml', { site: 'maxroll' })]
  ]
  const shows = async (expected: object): Promise<void> => {
    await vi.waitFor(async () => {
      await desk.look()
      expect(desk.state()).toMatchObject(expected)
    })
  }
  const andThen = async (): Promise<void> => {
    await written()
    await desk.look()
  }
  const MERC_2 = { className: 'mercenary', character: { level: 2 } }
  const LICH_92 = { className: 'witch', character: { level: 92 }, isSupposed: true }
  /** Seen in a real game: the log saw her levels, and never the ascendancy. */
  const both = (): void => {
    log.level('Ana', 'Witch', 2).take('w1').level('Ana', 'Witch', 92)
    log.entered().level('Rui', 'Mercenary', 2).take('r1')
  }
  /** The app is closed and opened: the store and the desk come from the disk. */
  const again = async (): Promise<void> => {
    store = open()
    ;({ desk, copied } = registerPoe2Live(store, service))
    await desk.look()
  }
  const open = (): Poe2BuildStore =>
    new Poe2BuildStore({
      userDataDir: root,
      fetchDeps: { fetchFn: async () => new Response(encodePob(LICH)) }
    })

  beforeEach(async () => {
    await writeFile(path.join(root, 'Lich.xml'), LICH)
    await store.remove(await keptId(90))
    await store.remove(await keptId(12))
    await store.importText(xmlOf('Mercenary', 'Witchhunter', 80), 'Merc.xml')
    await again()
  })

  it.each(ways)('supposes the one of its class the log knows: by %s', async (_way, bring) => {
    both()
    await follow()
    await shows(MERC_2)
    await bring()
    await shows(LICH_92)
    expect(desk.state().character?.taken).toEqual([101])
    expect((await judge(wand(70))).of).toMatchObject({ className: 'witch', level: 92 })
    await again()
    await shows({ className: 'witch', character: { level: 92 } })
    // The game opened again and her standing still show nobody else.
    log.opened().entered()
    await andThen()
    expect(desk.state()).toMatchObject({ className: 'witch', character: { level: 92 } })
  })

  it('supposes the last played of two, and also one that already has a build', async () => {
    log.level('Bia', 'Witch', 2).take('v1').level('Bia', 'Witch', 60).entered()
    both()
    await follow()
    await store.importText(LICH_TWO, 'Old.xml')
    await store.edits.linkCharacter(characterOf(92), await keptId(91))
    await store.edits.linkCharacter(characterOf(60), await keptId(91))
    await store.use(await keptId(80))
    await shows(MERC_2)
    await store.importCode(LICH)
    await shows(LICH_92)
    expect((await judge(wand(70))).build?.character.level).toBe(90)
    await desk.answer({ question: null, option: characterOf(60) })
    expect(desk.state()).toMatchObject({ character: { level: 60 }, isSaid: true })
  })

  it('shows no points of another when the log knows nobody of its class', async () => {
    log.level('Rui', 'Mercenary', 2).take('r1')
    await follow()
    await shows(MERC_2)
    await store.importCode(LICH)
    const nobody = { character: null, className: null, saidBuild: expect.any(String) }
    await shows(nobody)
    // Its items go by the build, as the app says then, and they tell nothing of who it is.
    for (const level of [1, 70]) {
      const judged = await judge(wand(level))
      expect(judged).not.toHaveProperty('why')
      expect(judged.build?.character.className).toBe('Witch')
    }
    await shows(nobody)
    await again()
    await shows(nobody)
  })

  it.each([
    ['known', both],
    ['never seen', () => void log.level('Rui', 'Mercenary', 2).take('r1')]
  ])('goes back to the Mercenary the game shows, with a Lich %s', async (_who, history) => {
    history()
    await follow()
    await shows(MERC_2)
    await store.importCode(LICH)
    await vi.waitFor(() => expect(desk.state().className).not.toBe('mercenary'))
    // With the app closed meanwhile.
    await desk.look()
    log.entered().level('Rui', 'Mercenary', 3).take('r2')
    await written()
    await again()
    await shows({ className: 'mercenary', character: { level: 3, taken: [501, 502] } })
    expect((await judge(wand(1))).build?.character.className).toBe('Mercenary')
    expect(await store.listKept()).toHaveLength(2)
    // What is on the screens changes only by the person.
    expect((await store.getCurrent())?.character.ascendancy).toBe('Lich')
  })

  it('goes by the build of the first run when the log is found only after it', async () => {
    await store.importCode(LICH)
    both()
    await written()
    expect(desk.state().characters).toEqual([])
    mocks.folder = path.join(root, 'person', TEST_GAME_FOLDER)
    const choose = mocks.handlers.get('poe2Live:chooseFolder') as (one: object) => Promise<unknown>
    await choose({ sender: {} })
    await shows(LICH_92)
  })
})

it('gives no verdict to a character without a build', async () => {
  await store.remove(await keptId(90))
  log.level('Ana', 'Lich', 92).take('w1')
  await follow()
  expect(await judge(wand(70))).toMatchObject({
    why: 'character-without-build',
    of: { className: 'lich', level: 92 },
    build: null
  })
  expect(loaded).toEqual([])
})

it('asks which build it is when two go with the class, and each character keeps its own', async () => {
  await store.importText(LICH_TWO, 'Other Lich.xml')
  log.level('Ana', 'Witch', 2).take('w1').level('Ana', 'Witch', 20)
  log.entered().level('Bia', 'Witch', 2).take('v1').level('Bia', 'Witch', 60)
  await follow()
  expect(await judge(wand(10))).toMatchObject({ why: 'which-build' })
  const second = await keptId(91)
  await store.edits.linkCharacter(characterOf(60), second)
  await judge(wand(10))
  expect(loaded).toEqual([])
  // The other one is left with the only build nobody has.
  await desk.answer({ question: null, option: characterOf(20) })
  await wear()
  const found = await judge(wand(10))
  expect(found.of).toMatchObject({ level: 20 })
  expect(loaded).toHaveLength(1)
  expect(loaded[0]).toContain('level="90"')
  // "None of these" leaves it without one.
  await store.edits.linkCharacter(characterOf(20), null)
  expect(await judge(wand(10))).toMatchObject({ why: 'character-without-build' })
})

it('does not answer for who left in the middle of the measuring', async () => {
  log
    .level('Rui', 'Monk', 2)
    .take('m1')
    .entered()
    .level('Ana', 'Witch', 2)
    .take('w1')
    .level('Ana', 'Lich', 92)
  await follow()
  await vi.waitFor(async () => expect((await judge(wand(1))).of).toMatchObject({ level: 92 }))
  await wear()
  const changed = vi.fn()
  copied.onPlayed(changed)
  whileMeasuring = async () => {
    log.level('Rui', 'Monk', 3).take('m2')
    await written()
    await desk.look()
  }
  expect((await judge(wand(1))).reading).toEqual({
    status: 'not-calculated',
    reason: 'build-changed'
  })
  await vi.waitFor(() => expect(changed).toHaveBeenCalled())
  whileMeasuring = async () => {}
  expect((await judge(wand(1))).of).toMatchObject({ className: 'monk', level: 3 })
})

it('knows the very piece the character wears', async () => {
  log.level('Ana', 'Lich', 92).take('w1')
  await follow()
  const wear = mocks.handlers.get('poe2Live:wear') as (...all: unknown[]) => Promise<unknown>
  await wear({}, [{ slot: 'Weapon 1', text: wand(70) }], characterOf(92))
  expect(await judge(wand(70).replaceAll('\n', '\r\n'))).toMatchObject({
    worn: 'Weapon 1',
    of: { level: 92 }
  })
  expect(loaded).toEqual([])
  expect((await judge(wand(70, 'Other Song'))).worn).toBeUndefined()
  expect(loaded).toHaveLength(1)
})

it('compares each character only with what that one wears', async () => {
  log.level('Ana', 'Lich', 92).take('w1')
  await follow()
  expect(await wear()).toEqual({
    is: 'kept',
    slot: 'Weapon 1',
    instead: [],
    already: false,
    character: characterOf(92)
  })
  log.level('Rui', 'Monk', 2).take('m1')
  await written()
  const ofRui = await judge(wand(1))
  expect(ofRui).toMatchObject({ kept: [], of: { className: 'monk' } })
  expect(ofRui.reading).toBeUndefined()
  // The very same piece is one more of this character.
  expect(await wear()).toMatchObject({
    slot: 'Weapon 1',
    already: false,
    instead: [],
    // There are two of them now, and the card says for whom it was.
    of: { className: 'monk', level: null }
  })
  log.level('Ana', 'Lich', 93).take('w2')
  await written()
  const ofAna = await judge(wand(1))
  expect(ofAna).toMatchObject({ kept: [{ slot: 'Weapon 1' }], mine: ['Weapon 1'] })
  expect(ofAna.reading?.status).toBe('calculated')
})

it('tells by the level which of two of the same class it was kept for', async () => {
  log.level('Ana', 'Witch', 2).take('w1').level('Ana', 'Lich', 92)
  log.entered().level('Bia', 'Witch', 2).take('v1').level('Bia', 'Lich', 60)
  await follow()
  await desk.answer({ question: null, option: characterOf(92) })
  expect(await wear()).toMatchObject({ is: 'kept', of: { className: 'lich', level: 92 } })
})

it('keeps it for who was in play at the copy when the game shows another right after', async () => {
  log.level('Rui', 'Monk', 2).take('m1').entered()
  log.level('Ana', 'Witch', 2).take('w1').level('Ana', 'Lich', 92)
  await follow()
  const [ana, rui] = [characterOf(92), characterOf(2)]
  const listed = store.listKept.bind(store)
  // The game tells of the monk while the build of the witch is still being read.
  vi.spyOn(store, 'listKept').mockImplementationOnce(async () => {
    log.entered().level('Rui', 'Monk', 3)
    await written()
    await desk.look()
    return listed()
  })
  const kept = await wear()
  expect(desk.who()).toMatchObject({ key: rui })
  expect(kept).toMatchObject({ is: 'kept', character: ana, of: { className: 'lich', level: null } })
  const worn = async (who: string): Promise<unknown> => {
    await desk.answer({ question: null, option: who })
    return (await judge(wand(1))).kept?.map(({ slot }) => slot)
  }
  expect(await worn(ana)).toEqual(['Weapon 1'])
  expect(await worn(rui)).toEqual([])
})

it('looks for more in the very piece they kept, and only in the build they play', async () => {
  log.level('Ana', 'Lich', 92).take('w1')
  await follow()
  const asked = { slot: 'Weapon 1', level: 90 }
  await wear()
  // The build on the screens is of somebody else.
  expect(await wishes(asked)).toBeNull()
  await store.use(await keptId(90))
  await vi.waitFor(async () =>
    expect(await wishes(asked)).toMatchObject({ values: { own: { head: { name: 'My Song' } } } })
  )
  expect(swapped).toEqual(['Weapon 1: My Song'])
  // Nothing was said of this place, so nothing is claimed about it.
  expect(await wishes({ slot: 'Boots', level: 90 })).toBeNull()
  // Copied once, another wand is only judged.
  await judge(wand(1))
  await wishes(asked)
  expect(new Set(swapped)).toEqual(new Set(['Weapon 1: My Song']))
})

const ring = (name: string): string =>
  `Item Class: Rings\nRarity: Rare\n${name}\nSapphire Ring\n--------\n+55 to maximum Life`

it('puts a second weapon where the first was, and brings that one back', async () => {
  log.level('Ana', 'Lich', 92).take('w1')
  await follow()
  await wear()
  const second = wand(1, 'New Song')
  expect(await wear(second)).toMatchObject({ slot: 'Weapon 1', instead: ['My Song'] })
  const undo = mocks.handlers.get('poe2Live:undoWear') as (...all: unknown[]) => Promise<unknown>
  expect(await undo({}, characterOf(92))).toMatchObject({
    worn: [{ slot: 'Weapon 1', name: 'My Song' }]
  })
})

it('fills the empty place first, then says what came off, which can be undone', async () => {
  log.level('Ana', 'Lich', 92).take('w1')
  await follow()
  const kept = { is: 'kept', already: false }
  expect(await wear(ring('One'))).toMatchObject({ ...kept, slot: 'Ring 1', instead: [] })
  expect(await wear(ring('One'))).toMatchObject({ slot: 'Ring 1', already: true })
  expect(await wear(ring('Two'))).toMatchObject({ ...kept, slot: 'Ring 2', instead: [] })
  const third = await copied.wear(ring('Three'), headOfItem(ring('Three')), 'Ring 2', true)
  // Both were just said to be worn: the older one gives way, wherever it was compared.
  expect(third).toMatchObject({ ...kept, slot: 'Ring 1', instead: ['One'] })
  const undo = mocks.handlers.get('poe2Live:undoWear') as (...all: unknown[]) => Promise<unknown>
  await undo({}, characterOf(92))
  const { kept: now } = await judge(ring('Four'))
  expect(now?.map(({ slot, name }) => `${slot}: ${name}`)).toEqual([
    'Ring 1: One, Sapphire Ring',
    'Ring 2: Two, Sapphire Ring'
  ])
})

it('says on the same card where the ring is once the person puts it right', async () => {
  log.level('Ana', 'Lich', 92).take('w1')
  await follow()
  const cards = cardDesk()
  await cards.wearing(ring('One'))
  await cards.wearing(ring('Two'))
  const { id } = cards.card()!
  expect(cards.card()?.kept).toMatchObject({ slot: 'Ring 2' })
  const right = mocks.handlers.get('poe2Live:rightPlace') as (...all: unknown[]) => Promise<unknown>
  await right({}, { slot: 'Ring 2', text: ring('Two') }, 'Ring 1', characterOf(92))
  expect(cards.card()).toMatchObject({
    id,
    kept: { slot: 'Ring 1', instead: [] },
    result: { answer: 'same', place: { slot: 'Ring 1' } }
  })
  expect((await judge(ring('Four'))).kept?.map(({ name }) => name)).toEqual([
    'Two, Sapphire Ring',
    'One, Sapphire Ring'
  ])
  cards.clear()
})

it('keeps nothing while it does not know which character is in play', async () => {
  log.level('Rui', 'Monk', 2).take('m1')
  await follow()
  expect(await wear(wand(70))).toEqual({ is: 'not-kept', why: 'which-character' })
  const jewel = 'Item Class: Jewels\nRarity: Rare\nBad Eye\nRuby\n--------\n+5 to Strength'
  expect(await wear(jewel)).toEqual({ is: 'not-kept', why: 'no-socket' })
  const rod = jewel.replace('Jewels', 'Fishing Rods').replace('Ruby', 'Fishing Rod')
  expect(await wear(rod)).toEqual({ is: 'not-kept', why: 'no-place' })
})

it('tells the AI the points marked by hand, each build with its own', async () => {
  await writeFile(
    path.join(root, 'app-preferences.json'),
    '{"character":"build","build":"its key"}'
  )
  await store.importText(LICH_TWO, 'Other Lich.xml')
  await desk.setOn(false)
  expect(await readLiveAhead(root)).toBeNull()
  const at = (await store.getCurrent())!.source.importedAt
  await store.edits.keepMarked(at, [101])
  expect((await readLiveAhead(root))?.points).toContain('"spent":1')
  await store.edits.keepMarked(at, [101, 102])
  const told = await readLiveAhead(root)
  expect(told?.points).toContain('marked by hand')
  expect(told?.points).toContain('"notables":[{"id":102,"name":"Big One"}]')
  await store.use(await keptId(90))
  expect(await readLiveAhead(root)).toBeNull()
  // After the app is opened again.
  const again = new Poe2BuildStore({ userDataDir: root })
  expect((await again.listKept()).find(({ level }) => level === 91)?.marked).toEqual([101, 102])
})

it('says what it does not know instead of saying that there are no points', async () => {
  await writeFile(
    path.join(root, 'app-preferences.json'),
    '{"character":"build","build":"its key"}'
  )
  await store.remove(await keptId(90))
  log.level('Ana', 'Lich', 92).take('w1')
  await follow()
  const told = await readLiveAhead(root)
  expect(told?.character).toContain('"level":92')
  expect(told?.points).toContain('never say that they have none')
  expect(told?.target).toContain('no build for this character')
})

it('has the person back in the engine after it looked at what a stage asks', async () => {
  const steps = [
    { from: 1, str: 0, dex: 0, int: 10 },
    { from: 9, str: 0, dex: 0, int: 62 }
  ]
  const asks = {
    ok: true,
    plain: true,
    gems: [{ name: 'Spark', from: 1, steps }],
    supports: [],
    pieces: [],
    points: [],
    has: { str: 20, dex: 20, int: 48, spirit: 0 },
    spirit: { asked: 0, has: 0, skills: [] },
    rewards: { spirit: 0, anyTaken: false }
  }
  const inEngine: string[] = []
  const reads = (async (
    { key }: DressedBuild<unknown>,
    read: (send: unknown) => Promise<unknown>
  ) => {
    inEngine.push(key)
    return { status: 'calculated', values: await read(async () => asks) }
  }) as never
  Object.assign(service, {
    readAs: reads,
    readAside: reads,
    prepareAs: async ({ key }: DressedBuild<unknown>) => void inEngine.push(key)
  })
  log.level('Rui', 'Monk', 2).take('m1').level('Rui', 'Monk', 5)
  await follow()
  await wear()
  await vi.waitFor(() => expect(inEngine.length).toBeGreaterThan(0))
  const person = inEngine.at(-1)
  inEngine.length = 0
  const ahead = mocks.handlers.get('poe2Live:ahead') as (event: unknown) => Promise<object>
  expect(await ahead({ sender: {} })).toMatchObject({ next: { what: 'int', need: 62 } })
  expect(inEngine.some((key) => key !== person)).toBe(true)
  await vi.waitFor(() => expect(inEngine.at(-1)).toBe(person))
})

it('puts the person in the engine as soon as they have another level, before anybody asks', async () => {
  const inEngine: string[] = []
  Object.assign(service, {
    prepareAs: async ({ key }: DressedBuild<unknown>) => void inEngine.push(key)
  })
  log.level('Rui', 'Monk', 2).take('m1').level('Rui', 'Monk', 5)
  await follow()
  await wear()
  await vi.waitFor(() => expect(inEngine.at(-1)).toContain('"level":5'))
  log.level('Rui', 'Monk', 6)
  await written()
  await desk.look()
  await vi.waitFor(() => expect(inEngine.at(-1)).toContain('"level":6'))
})
