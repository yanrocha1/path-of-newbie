import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Poe2PhaseReading } from '../../../shared/poe2/engine'
import {
  POE2_COPIED_ITEM_REQUESTS,
  type CopiedItemState,
  type CopiedKept
} from '../../../shared/poe2/copied-item'
import { TABLETS } from '../../../shared/poe2/copied-item/tablets.test-support'
import { isPoe2AllowedIpcHandleChannel } from '../../../shared/poe2/ipc-allowlist'
import type { CopiedItemAct } from '../../../shared/poe2/windows/glance'
import type { TradeValueDesk } from '../trade-value'
import type { CopiedWorth } from '../../../shared/poe2/trade'
import type { CopiedPiece } from '../engine/build-copied-piece'
import type { WarmUpEnd } from '../engine/pob-engine-warm-up'
import { parsePob2Xml } from '../build/pob-parser'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import type { LiveJudged } from '../live/judge-copied'
import { createGameFront } from '../live/game-front'
import { isGameName } from '../live/game-open'
import { registerPoe2CopiedItem } from './copied-item-ipc'

type Handler = (event: { app: boolean }, input?: unknown) => Promise<CopiedItemState>
type Reading = Poe2PhaseReading<CopiedPiece>

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(),
  toApp: vi.fn(),
  toMini: vi.fn(),
  showApp: vi.fn(),
  press: (_act: unknown): void => {}
}))
vi.mock('electron', () => ({
  clipboard: {
    readText: () => {
      throw new Error('a test asked for the real clipboard')
    }
  },
  ipcMain: { handle: (channel: string, handler: unknown) => mocks.handlers.set(channel, handler) }
}))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: ({ app }: { app: boolean }) => app,
  sendToTrustedUIRenderer: mocks.toApp
}))
vi.mock('../windows/glance-window', () => ({ showApp: mocks.showApp }))
vi.mock('../windows/poe2-windows', () => ({
  showCopiedItem: mocks.toMini,
  feedWholeSearch: () => {},
  copyOpensWhole: () => false,
  onCopiedItemAct: (act: (act: unknown) => void) => void (mocks.press = act)
}))

const item = (name: string): string =>
  `Item Class: Rings\nRarity: Rare\n${name}\nSapphire Ring\n--------\n+55 to maximum Life`
const same = {
  status: 'calculated',
  phaseKey: 'stage-1',
  values: {
    judged: {
      answer: 'same',
      reason: null,
      facts: null,
      unread: [],
      minion: false,
      places: [],
      withRunes: null
    },
    numbers: null,
    also: null
  }
} satisfies Reading

let folder: string
let count: number
let text: string
let build: object | null
let tellBuild: (build: object | null) => void = () => {}
let tellPhase: (key: string) => void
let tellPlayed: (character: string | null) => void
let tellPieces: (texts: readonly string[]) => void
/** What is known without measuring; null to wait for the test to answer it. */
let own: LiveJudged | null
/** The number of the program in front; the game is 40. */
let front: number
const warmUp = vi.fn(async (): Promise<WarmUpEnd> => 'open')
const awaitItems = vi.fn()
let isFollowing: boolean
/** The person kept something in both places of a ring. */
const RINGS: LiveJudged['kept'] = [
  { slot: 'Ring 1', name: 'My Loop, Sapphire Ring', kind: 'ring' },
  { slot: 'Ring 2', name: 'My Band, Iron Ring', kind: 'ring' }
]
const KEPT = {
  is: 'kept',
  slot: 'Ring 1',
  instead: ['My Loop'],
  already: false,
  character: 'lich'
} satisfies CopiedKept
const wear = vi.fn(async (..._worn: unknown[]): Promise<CopiedKept> => KEPT)
const read = vi.fn(async () => text)
/** Each measuring waits here until the test answers it. */
let measured: { text: string; signal: AbortSignal; answer: (reading: Reading) => void }[]

const call = (name: string, input?: unknown, app = true): Promise<CopiedItemState> =>
  (mocks.handlers.get(name.includes(':') ? name : `poe2CopiedItem:${name}`) as Handler)(
    { app },
    input
  )
const wait = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 400))
const copy = async (next: string): Promise<void> => {
  count += 1
  text = next
  await wait()
}
const shown = async (): Promise<CopiedItemState['card']> => (await call('get')).card
let registered: ReturnType<typeof registerPoe2CopiedItem>
/** Each question to the trade site waits here too. */
let checked: {
  text: string
  first: unknown
  signal: AbortSignal
  answer: (found: Awaited<ReturnType<TradeValueDesk['closer']>>) => void
}[]
let looked: {
  text: string
  signal: AbortSignal
  tell: (worth: CopiedWorth) => void
  /** The site has nothing more to say. */
  end: () => void
}[]
const none = async (): Promise<null> => null
const UNUSED = { linesOf: none, forSaleOf: none, adjusted: none, askedByAi: none, paidFor: none }
const start = ({ isTest = false, withValues = true } = {}): void => {
  // The app of before is closed: left on, it would take the copies and answers of this one.
  tellBuild(null)
  // A watch left on by another test asks into its own list.
  const closers = checked
  const questions = looked
  registered = registerPoe2CopiedItem(
    {
      getUserDataDir: () => folder,
      getCurrent: async () => build as never,
      subscribe: (listener) => {
        tellBuild = listener as typeof tellBuild
        return () => {}
      }
    },
    {
      onPhase: (listener) => {
        tellPhase = listener
      },
      inGame: { warmUp, awaitItems }
    },
    {
      judge: async (raw, signal) => {
        const about = own
        if (about && ['why', 'worn', 'kept'].some((known) => known in about)) {
          return about
        }
        const reading = await new Promise<Reading>((answer) =>
          measured.push({ text: raw, signal, answer })
        )
        return { ...about, kept: RINGS, reading }
      },
      wear,
      onPieces: (listener) => {
        tellPieces = listener
      },
      onPlayed: (listener) => {
        tellPlayed = listener
      },
      isFollowing: () => isFollowing,
      isTest
    },
    () => ({ count: () => count, isPrivate: () => false, read }),
    null,
    withValues
      ? {
          of: (raw, signal, tell) =>
            new Promise((end) => questions.push({ text: raw, signal, tell, end })),
          closer: (raw, first, signal) =>
            new Promise((answer) => closers.push({ text: raw, first, signal, answer })),
          ...UNUSED,
          forgetSeen: async () => {}
        }
      : null,
    createGameFront({
      inFront: () => front,
      programs: async () => [
        { pid: 40, name: 'PathOfExile.exe' },
        { pid: 41, name: 'PathOfExile.exe' },
        { pid: 7, name: 'browser.exe' }
      ],
      isGame: isGameName
    })
  )
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-copied-'))
  count = 1
  own = null
  front = 7
  isFollowing = true
  text = 'a password from before'
  build = parsePob2Xml(PRETEND_XML, {
    kind: 'file',
    importedAt: '2026-12-24T00:00:00.000Z',
    fileName: 'mine.xml'
  })
  measured = []
  looked = []
  checked = []
  vi.clearAllMocks()
  // Turned off by the person: what each test begins from.
  await writeFile(path.join(folder, 'poe2-copied-item.json'), '{"on":false}')
  await writeFile(path.join(folder, 'poe2-trade-site.json'), '{"on":true,"told":"closed"}')
  wear.mockReset()
  start()
})
afterEach(async () => {
  await call('setOn', false)
  await rm(folder, { recursive: true, force: true, maxRetries: 5 })
})

it('answers only what the window may ask, and all of it', () => {
  expect([...mocks.handlers.keys()].toSorted()).toEqual([...POE2_COPIED_ITEM_REQUESTS].toSorted())
  expect([...mocks.handlers.keys()].filter((one) => !isPoe2AllowedIpcHandleChannel(one))).toEqual(
    []
  )
})

const OFF = { on: false, broken: false, asksSite: true, card: null }

/** As in the first opening of the app. */
async function startNew(isTest = false): Promise<void> {
  await call('get')
  await rm(path.join(folder, 'poe2-copied-item.json'))
  start({ isTest })
}

it('is on from the first opening, says it is new, and keeps the off of the person', async () => {
  await startNew()
  expect(await call('get')).toMatchObject({ on: true, untold: true })
  await copy(item('First'))
  expect(read).toHaveBeenCalledOnce()
  expect((await call('setOn', true)).untold).toBeUndefined()
  await call('setOn', false)
  start()
  expect(await call('get')).toEqual(OFF)
  await copy(item('Off'))
  expect(read).toHaveBeenCalledOnce()
})

it('keeps nothing of a copy that is no item, which may be a password', async () => {
  setFlagsFromString('--expose-gc')
  const clean = runInNewContext('gc') as () => void
  await call('setOn', true)
  // An object, since only of those can it be asked whether anybody still has it.
  const copied = async (words: string): Promise<WeakRef<object>> => {
    const one = Object(words)
    await copy(one)
    text = ''
    read.mockClear()
    return new WeakRef(one)
  }
  const isKept = async (one: WeakRef<object>): Promise<boolean> => {
    await wait()
    clean()
    return one.deref() !== undefined
  }
  const password = await copied('hunter2')
  expect(await isKept(password)).toBe(false)
  // The same question, of what is kept on purpose.
  expect(await isKept(await copied(item('Mine')))).toBe(true)
})

it('never looks at the real copies of the person in a test launch', async () => {
  await startNew(true)
  expect(await call('get')).toEqual(OFF)
  await copy(item('Real'))
  expect(read).not.toHaveBeenCalled()
})

it('tells of one not identified what its text already says', async () => {
  await call('setOn', true)
  const bow = 'Rarity: Magic\nCrude Bow\n--------\nRequires: Level 11\n--------\nItem Level: 12'
  await copy(`Item Class: Bows\n${bow}\n--------\nUnidentified`)
  const judged = { ...same.values.judged, answer: 'cannot-tell', reason: 'unidentified' } as const
  measured[0].answer({ ...same, values: { ...same.values, judged } })
  await vi.waitFor(async () =>
    expect((await shown())?.result?.known).toMatchObject({ itemLevel: 12, asks: 11, has: null })
  )
})

it('reads nothing until the person turns it on, and nothing after they turn it off', async () => {
  await copy(item('Before'))
  expect(read).not.toHaveBeenCalled()
  expect(await call('setOn', true)).toMatchObject({ on: true, broken: false, card: null })
  await copy(item('While on'))
  expect(read).toHaveBeenCalledOnce()
  expect((await shown())?.head.name).toBe('While on')
  expect(await call('setOn', false)).toMatchObject({ on: false, card: null })
  await copy(item('After'))
  expect(read).toHaveBeenCalledOnce()
  expect(measured).toHaveLength(1)
  expect(measured[0].signal.aborted).toBe(true)
})

it('answers a tablet with no build loaded, and gets the engine ready only when one arrives', async () => {
  build = null
  start()
  await call('setOn', true)
  front = 40
  await copy(TABLETS.magic.en)
  expect(await shown()).toMatchObject({
    about: { type: 'tablet', line: 'Adds Abysses to a Map · 10 uses remaining' },
    result: { why: 'not-equipment' }
  })
  expect(measured).toEqual([])
  expect(awaitItems).not.toHaveBeenCalledWith(true)
  expect(warmUp).not.toHaveBeenCalled()
  build = {}
  tellBuild(build)
  expect(awaitItems).toHaveBeenLastCalledWith(true)
  await copy(item('With build'))
  expect((await shown())?.head.name).toBe('With build')
  tellBuild(null)
  expect(await shown()).toBeNull()
})

it('lets any other text go without a trace', async () => {
  await call('setOn', true)
  mocks.toApp.mockClear()
  await copy('my bank password')
  await copy(`${item('Huge')}${'\n+1 to Strength'.repeat(3000)}`)
  expect(read).toHaveBeenCalledTimes(2)
  expect(measured).toEqual([])
  expect(await shown()).toBeNull()
  expect(mocks.toApp).not.toHaveBeenCalled()
  expect(mocks.toMini).not.toHaveBeenCalled()
  const kept = await readFile(path.join(folder, 'poe2-copied-item.json'), 'utf8')
  expect(JSON.parse(kept)).toEqual({ on: true })
})

it('stops the first of two, and never shows its answer', async () => {
  await call('setOn', true)
  await copy(item('First'))
  await copy(item('Second'))
  expect(measured.map(({ signal }) => signal.aborted)).toEqual([true, false])
  measured[0].answer(same)
  await wait()
  expect(await shown()).toMatchObject({ head: { name: 'Second' }, result: null })
  measured[1].answer(same)
  await vi.waitFor(async () => expect((await shown())?.result?.answer).toBe('same'))
  expect(mocks.toMini).toHaveBeenLastCalledWith(await shown())
})

it('measures again for the build that arrived in the middle, and again when the engine asks', async () => {
  await call('setOn', true)
  await copy(item('Ring'))
  tellBuild({ other: true })
  await vi.waitFor(() =>
    expect(measured.map(({ signal }) => signal.aborted)).toEqual([true, false])
  )
  measured[0].answer(same)
  measured[1].answer({ status: 'not-calculated', reason: 'build-changed' })
  // The engine noticed another build by itself.
  await vi.waitFor(() => expect(measured).toHaveLength(3))
  measured[2].answer(same)
  await vi.waitFor(async () => expect((await shown())?.result?.answer).toBe('same'))
})

it('starts again for the character that came into play in the middle, and says whom it is for', async () => {
  await call('setOn', true)
  own = { of: { is: 'character', className: 'lich', level: 92 } }
  await copy(item('Ring'))
  own = { of: { is: 'character', className: 'monk', level: 3 } }
  tellPlayed('another')
  await vi.waitFor(() => expect(measured).toHaveLength(2))
  expect(measured[0].signal.aborted).toBe(true)
  measured[0].answer(same)
  measured[1].answer(same)
  await vi.waitFor(async () =>
    expect((await shown())?.result).toMatchObject({ answer: 'same', of: { level: 3 } })
  )
})

it('never lets the open build answer for a character without one', async () => {
  own = { why: 'character-without-build', of: { is: 'character', className: 'lich', level: 92 } }
  await call('setOn', true)
  await copy(item('Ring'))
  await vi.waitFor(async () =>
    expect((await shown())?.result).toMatchObject({
      answer: 'not-measured',
      why: 'character-without-build',
      of: { className: 'lich' }
    })
  )
  own = { worn: 'Ring 1' }
  tellPlayed('another')
  await vi.waitFor(async () => expect((await shown())?.result?.answer).toBe('same'))
  expect(measured).toEqual([])
})

it('says why when it cannot measure', async () => {
  await call('setOn', true)
  await copy(item('Ring'))
  measured[0].answer({ status: 'not-calculated', reason: 'low-memory' })
  await vi.waitFor(async () =>
    expect((await shown())?.result).toMatchObject({ answer: 'not-measured', why: 'low-memory' })
  )
})

describe('the engine, for the first item copied in the game', () => {
  const goesTo = async (program: number): Promise<void> => {
    front = program
    await wait()
  }

  it('is opened once for each time the game is opened', async () => {
    await call('setOn', true)
    await goesTo(7)
    expect(warmUp).not.toHaveBeenCalled()
    await goesTo(40)
    await goesTo(7)
    await goesTo(40)
    expect(warmUp).toHaveBeenCalledTimes(1)
    await goesTo(41)
    expect(warmUp).toHaveBeenCalledTimes(2)
  })

  it('is tried again when the person comes back, if there was no memory for it', async () => {
    warmUp.mockResolvedValueOnce('not-now')
    await call('setOn', true)
    await goesTo(40)
    await goesTo(7)
    await goesTo(40)
    await goesTo(7)
    await goesTo(40)
    expect(warmUp).toHaveBeenCalledTimes(2)
  })

  it('is not tried at each return to the game when it does not work', async () => {
    warmUp.mockResolvedValue('failed')
    await call('setOn', true)
    for (const program of [40, 7, 40, 7, 40]) {
      await goesTo(program)
    }
    expect(warmUp).toHaveBeenCalledTimes(1)
    warmUp.mockResolvedValue('open')
  })

  it('stays closed while the person does not want the game followed', async () => {
    isFollowing = false
    await call('setOn', true)
    await goesTo(40)
    expect(warmUp).not.toHaveBeenCalled()
    await goesTo(7)
    isFollowing = true
    await goesTo(40)
    expect(warmUp).toHaveBeenCalledTimes(1)
  })

  it('is kept for the game only while copied items are answered, and opened again after', async () => {
    await call('setOn', true)
    await goesTo(40)
    expect(awaitItems).toHaveBeenLastCalledWith(true)
    await call('setOn', false)
    expect(awaitItems).toHaveBeenLastCalledWith(false)
    await call('setOn', true)
    await wait()
    expect(warmUp).toHaveBeenCalledTimes(2)
    tellBuild(null)
    expect(awaitItems).toHaveBeenLastCalledWith(false)
  })

  it('stays closed while the person wants no copied items, or has no build', async () => {
    await goesTo(40)
    build = null
    tellBuild(null)
    await call('setOn', true)
    await goesTo(7)
    await goesTo(40)
    expect(warmUp).not.toHaveBeenCalled()
  })
})

describe('short of memory', () => {
  const short = { status: 'not-calculated', reason: 'low-memory' } as const
  const settles = (ms = 0): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)
  beforeEach(async () => {
    await call('setOn', true)
    await copy(item('Ring'))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    measured[0].answer(short)
    await vi.waitFor(async () => expect((await shown())?.result?.why).toBe('low-memory'))
  })
  afterEach(() => void vi.useRealTimers())

  it('measures the item again by itself, with the reason in sight, until there is room', async () => {
    await settles(10_000)
    expect(measured).toHaveLength(2)
    expect((await shown())?.result?.why).toBe('low-memory')
    measured[1].answer(short)
    await settles()
    await vi.waitFor(async () => {
      await settles(10_000)
      expect(measured).toHaveLength(3)
    })
    measured[2].answer(same)
    await vi.waitFor(async () => expect((await shown())?.result?.answer).toBe('same'))
    await settles(60_000)
    expect(measured).toHaveLength(3)
  })

  it('stops once the person closes the card', async () => {
    mocks.press({ name: 'item-dismiss', id: (await shown())!.id })
    await settles(60_000)
    expect(measured).toHaveLength(1)
    expect(await shown()).toBeNull()
  })
})

it('remembers the choice, and starts off when its file is damaged', async () => {
  await call('setOn', true)
  start()
  expect((await call('get')).on).toBe(true)
  await call('setOn', false)
  start()
  expect((await call('get')).on).toBe(false)
})

it('keeps the last choice when it is turned on and off at once', async () => {
  for (const last of [false, true, false]) {
    const answers = await Promise.all([!last, last, !last, last].map((on) => call('setOn', on)))
    expect(answers.at(-1)?.on).toBe(last)
    expect((await call('get')).on).toBe(last)
    const kept = await readFile(path.join(folder, 'poe2-copied-item.json'), 'utf8')
    expect(JSON.parse(kept)).toEqual({ on: last })
  }
})

it('does only what was pressed on the item that is there', async () => {
  await call('setOn', true)
  await copy(item('Ring'))
  const { id } = (await shown())!
  const press = (act: CopiedItemAct): void => mocks.press(act)
  press({ name: 'item-ask', id: 'another' })
  expect(mocks.showApp).not.toHaveBeenCalled()
  // The browser it opens is what the person wants to see, not the app over it.
  press({ name: 'item-search', id })
  expect(mocks.showApp).not.toHaveBeenCalled()
  expect(mocks.toApp).toHaveBeenLastCalledWith('poe2CopiedItem:wanted', { id, what: 'search' })
  press({ name: 'item-wear', id, slot: 'Ring 2' })
  const wear = { id, what: 'wear', slot: 'Ring 2' }
  expect(mocks.toApp).toHaveBeenLastCalledWith('poe2CopiedItem:wanted', wear)
  // Whoever says so in the game stays in it.
  expect(mocks.showApp).not.toHaveBeenCalled()
  press({ name: 'item-ask', id })
  expect(mocks.showApp).toHaveBeenCalledOnce()
  press({ name: 'item-dismiss', id: 'another' })
  expect(await shown()).not.toBeNull()
  press({ name: 'item-dismiss', id })
  expect(await shown()).toBeNull()
})

it.each([
  ['get', undefined],
  ['setOn', true],
  ['dismiss', 'an-id']
])('refuses %s from any page but the app', async (name, input) => {
  await expect(async () => call(name, input, false)).rejects.toThrow('only the app window')
})

it.each([
  ['setOn', 'yes'],
  ['setOn', undefined],
  ['setOn', { on: true }],
  ['dismiss', 7],
  ['dismiss', 'a'.repeat(81)]
])('refuses %s with %o', async (name, input) => {
  await expect(async () => call(name, input)).rejects.toThrow('Blocked by Path of Newbie')
  expect((await call('get')).on).toBe(false)
})

it('compares with the piece the person kept there, and says so', async () => {
  const place = {
    slot: 'Ring 1',
    out: 'My Loop, Sapphire Ring',
    outUnread: [],
    newSkills: [],
    lostSkills: [],
    runes: [],
    anoint: null,
    change: { gain: {}, worse: [], better: [], lacks: [] },
    answer: 'not-better',
    unsure: false
  }
  const against = (slot: string): Reading => {
    const judged = { ...same.values.judged, answer: 'not-better', places: [{ ...place, slot }] }
    return { ...same, values: { judged, numbers: null } } as never
  }
  own = { reading: against('Ring 1'), kept: RINGS }
  await call('setOn', true)
  await copy(item('Found'))
  expect((await shown())?.result).toMatchObject({
    answer: 'not-better',
    against: 'mine',
    place: { slot: 'Ring 1', out: 'My Loop, Sapphire Ring' }
  })
  // Another stage of the target has nothing to do with it.
  tellPhase('stage-2')
  expect((await shown())?.result).not.toBeNull()
  // Worse than that one, but nothing is known of the other hand.
  own = { reading: against('Ring 1'), kept: RINGS!.slice(0, 1) }
  tellPieces([item('Another')])
  await vi.waitFor(async () =>
    expect((await shown())?.result).toMatchObject({
      answer: 'alone',
      alone: { slot: 'Ring 2', why: 'unknown' }
    })
  )
  // Putting on the item of the card itself changes nothing in what it says.
  own = { why: 'which-build' }
  tellPieces([item('Found')])
  await wait()
  expect((await shown())?.result?.answer).toBe('alone')
})

it('of a new character, says what the item gives and never that it is no better', async () => {
  own = { kept: [], level: 3 }
  await call('setOn', true)
  await copy(item('First'))
  const { result } = (await shown())!
  expect(result).toMatchObject({
    answer: 'alone',
    against: null,
    sale: null,
    alone: { slot: 'Ring 1', why: 'unknown' },
    reasons: [{ is: 'gives', what: 'life', amount: 55 }]
  })
  expect(measured).toEqual([])
  // What the build asks there is of the stage on the screens.
  tellPhase('stage-2')
  expect((await shown())?.result).toBeNull()
  await vi.waitFor(async () => expect((await shown())?.result?.answer).toBe('alone'))
})

describe('the same item copied twice', () => {
  const twice = async (first: string, second = first, between = 200): Promise<void> => {
    count += 1
    text = first
    await new Promise((resolve) => setTimeout(resolve, between))
    await copy(second)
  }
  beforeEach(async () => {
    front = 40
    await call('setOn', true)
    await wait()
  })

  it('is kept as worn, and the lesson is over, also in the next start', async () => {
    await copy(item('Before'))
    expect(await shown()).toMatchObject({ teach: true })
    await twice(item('Ring'))
    await vi.waitFor(async () => expect((await shown())?.kept).toEqual(KEPT))
    // Whether the app knows all its lines goes along: a jewel it does not know asks for its socket.
    expect(wear.mock.lastCall).toEqual([item('Ring'), expect.anything(), null, true])
    expect((await shown())?.result?.answer).toBe('same')
    // The pieces changed because of it: the card stays as it is.
    tellPieces([item('Ring')])
    tellPlayed('lich')
    expect((await shown())?.kept).toEqual(KEPT)
    // Undone in the app.
    tellPieces([])
    expect(await shown()).not.toHaveProperty('kept')
    await copy(item('After'))
    expect(await shown()).not.toHaveProperty('teach')
    start()
    await call('get')
    await copy(item('Later'))
    expect(await shown()).not.toHaveProperty('teach')
  })

  it('keeps nothing of two items, of one copied slowly, nor out of the game', async () => {
    await twice(item('One'), item('Two'))
    await twice(item('Slow'), item('Slow'), 2200)
    front = 7
    await wait()
    await twice(item('Site'))
    await wait()
    expect(wear).not.toHaveBeenCalled()
    expect(await shown()).not.toHaveProperty('kept')
  })

  it.each([
    ['an item not identified', `${item('Ring')}\n--------\nUnidentified`],
    ['a jewel', 'Item Class: Jewels\nRarity: Rare\nDoom Star\nRuby\n--------\nItem Level: 60']
  ])('does not teach to copy %s twice, which would keep nothing', async (_what, text) => {
    await copy(text)
    expect((await shown())?.text).toBe(text)
    expect(await shown()).not.toHaveProperty('teach')
    await copy(item('Ring'))
    expect(await shown()).toMatchObject({ teach: true })
  })

  it('says why it kept nothing, and keeps teaching', async () => {
    wear.mockResolvedValue({ is: 'not-kept', why: 'which-character' })
    await twice(item('Ring'))
    await vi.waitFor(async () =>
      expect(await shown()).toMatchObject({ kept: { is: 'not-kept' }, teach: true })
    )
  })
})

describe('the value of the copied item', () => {
  const found: CopiedWorth = {
    is: 'range',
    total: 37,
    at: 1,
    league: 'Pretend League',
    search: {
      status: { option: 'available' },
      stats: [],
      filters: { type_filters: { filters: {} } }
    },
    low: 0.7,
    high: 1.1,
    currency: 'exalted',
    trust: 'high',
    why: 'many-near',
    sellers: 9
  }

  beforeEach(async () => {
    front = 40
    await wait()
  })

  it('works over the game too, from the notice on', async () => {
    await startNew()
    expect(await call('get')).toMatchObject({ on: true, untold: true, asksSite: true })
    await copy(item('Ring'))
    expect(await shown()).toMatchObject({ asksWorth: true })
    looked[0].tell(found)
    expect(mocks.toMini.mock.lastCall?.[0]).toMatchObject({ head: { name: 'Ring' }, worth: found })
  })

  it('is asked for only when the person copies an item: not at the start, nor for another build', async () => {
    await call('setOn', true)
    await wait()
    await copy('my bank password')
    expect(looked).toEqual([])
    await copy(item('Ring'))
    tellBuild({ other: true })
    tellPhase('stage-2')
    await wait()
    expect(looked.map(({ text: raw }) => raw)).toEqual([item('Ring')])
  })

  it('is asked for only with the game in front, also for what is copied twice elsewhere', async () => {
    await call('setOn', true)
    front = 7
    await copy(item('From A Page'))
    await copy(item('From A Page'))
    await wait()
    expect((await shown())?.head.name).toBe('From A Page')
    expect(await shown()).not.toHaveProperty('asksWorth')
    expect(looked).toEqual([])
    front = 40
    await copy(item('Ring'))
    expect(looked.map(({ text: raw }) => raw)).toEqual([item('Ring')])
  })

  it('holds nothing, and stays when the rest arrives', async () => {
    await call('setOn', true)
    await copy(item('Ring'))
    expect(await shown()).toMatchObject({ head: { name: 'Ring' }, result: null })
    looked[0].tell(found)
    expect((await shown())?.worth).toEqual(found)
    expect(mocks.toMini.mock.lastCall?.[0]).toHaveProperty('worth', found)
    measured.forEach(({ answer }) => answer(same))
    await vi.waitFor(async () => expect((await shown())?.result?.answer).toBe('same'))
    expect((await shown())?.worth).toEqual(found)
  })

  it('does not stay on its way when there is no search for one like it', async () => {
    await call('setOn', true)
    await copy(item('Ring'))
    looked[0].end()
    await vi.waitFor(async () => expect((await shown())?.worth).toEqual({ is: 'unasked' }))
    await copy(item('Other'))
    looked[1].tell(found)
    looked[1].end()
    await wait()
    expect((await shown())?.worth).toEqual(found)
  })

  it('is looked at closer only by a press, one at a time, and never for an item left behind', async () => {
    await call('setOn', true)
    await copy(item('Ring'))
    looked[0].tell({ ...found, canCheck: true })
    expect(checked).toEqual([])
    const { id } = (await shown())!
    const pressed = [call('checkCloser', id), call('checkCloser', id)]
    await wait()
    expect(checked).toHaveLength(1)
    expect(await shown()).toMatchObject({ worth: { low: 0.7 }, closer: { is: 'looking' } })
    checked[0].answer({ is: 'wait', until: 9 })
    await Promise.all(pressed)
    expect(await shown()).toMatchObject({ worth: { low: 0.7 }, closer: { is: 'wait', until: 9 } })
    const again = call('checkCloser', id)
    await wait()
    await copy(item('Other'))
    expect(checked[1].signal.aborted).toBe(true)
    checked[1].answer({ ...found, low: 5 })
    await again
    expect(await shown()).toMatchObject({ head: { name: 'Other' } })
    expect(await shown()).not.toHaveProperty('worth')
  })

  it('of an item left behind is let go', async () => {
    await call('setOn', true)
    await copy(item('First'))
    await copy(item('Second'))
    expect(looked.map(({ signal }) => signal.aborted)).toEqual([true, false])
    looked[0].tell(found)
    expect(await shown()).not.toHaveProperty('worth')
  })

  it('is not asked for after the person turns it off, also in the next start', async () => {
    await call('setOn', true)
    await copy(item('Ring'))
    looked[0].tell(found)
    expect(await call('setAsksSite', false)).toMatchObject({ asksSite: false })
    expect(await shown()).not.toHaveProperty('worth')
    // Nothing more is waited for.
    expect(await shown()).not.toHaveProperty('asksWorth')
    await copy(item('Other'))
    start()
    await call('get')
    await copy(item('Another'))
    expect(looked).toHaveLength(1)
    expect(await call('setAsksSite', true)).toMatchObject({ asksSite: true })
  })

  it('goes to the last ones, which only the app sees and which can be forgotten', async () => {
    const values = (app = true): Promise<unknown> => call('poe2LastValues:get', undefined, app)
    await call('setOn', true)
    await copy(item('Ring'))
    looked[0].tell(found)
    const one = { league: 'Pretend League', card: { head: { name: 'Ring' }, worth: found } }
    expect(await values()).toMatchObject({ values: [one] })
    expect(mocks.toApp).toHaveBeenCalledWith('poe2LastValues:changed', await values())
    await expect(values(false)).rejects.toThrow('Blocked')
    await expect(call('poe2LastValues:searchAgain', 'item', false)).rejects.toThrow('Blocked')
    await expect(call('poe2LastValues:searchAgain', 7)).rejects.toThrow('Blocked')
    expect(await registered.forgetValues()).toBe(true)
    start()
    expect(await values()).toEqual({ values: [], again: null })
  })

  it('takes the choice only from the app, and has none in a version without it', async () => {
    await expect(call('setAsksSite', false, false)).rejects.toThrow()
    await expect(call('setAsksSite', 'no')).rejects.toThrow('Blocked')
    await expect(call('siteTold', 'closed', false)).rejects.toThrow()
    await expect(call('siteTold', 'no')).rejects.toThrow('Blocked')
    start({ withValues: false })
    expect(await call('get')).not.toHaveProperty('asksSite')
    await expect(call('setAsksSite', true)).rejects.toThrow('Blocked')
  })
})
