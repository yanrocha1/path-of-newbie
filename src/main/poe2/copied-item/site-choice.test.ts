import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CopiedItemState } from '../../../shared/poe2/copied-item'
import {
  CURRENT_TRADE_LEAGUE,
  type AdjustChosen,
  type AdjustedWorth,
  type CopiedWorth
} from '../../../shared/poe2/trade'
import { createGameFront } from '../live/game-front'
import { isGameName } from '../live/game-open'
import { registerPoe2CopiedItem } from './copied-item-ipc'

type Handler = (event: { app: boolean }, ...input: unknown[]) => Promise<CopiedItemState>
const mocks = vi.hoisted(() => ({ handlers: new Map<string, unknown>() }))
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, handler: unknown) => mocks.handlers.set(channel, handler) }
}))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: ({ app }: { app: boolean }) => app,
  sendToTrustedUIRenderer: () => {}
}))
vi.mock('../windows/glance-window', () => ({ showApp: () => {} }))
vi.mock('../windows/poe2-windows', () => ({
  showCopiedItem: () => {},
  onCopiedItemAct: () => {},
  feedWholeSearch: () => {},
  copyOpensWhole: () => false
}))

const CHOICE = [{ key: 'line # to maximum life', min: 40 }]
const FILE = 'poe2-trade-site.json'
const item = (name: string): string =>
  `Item Class: Rings\nRarity: Rare\n${name}\nSapphire Ring\n--------\n+55 to maximum Life`
const FOUND = {
  is: 'range',
  total: 37,
  at: 1,
  league: CURRENT_TRADE_LEAGUE,
  search: {
    status: { option: 'available' },
    stats: [],
    filters: { type_filters: { filters: {} } }
  },
  low: 1,
  high: 2,
  currency: 'exalted',
  trust: 'low',
  why: 'few',
  sellers: 2,
  canCheck: true
} as unknown as CopiedWorth

let folder: string
let clipboard: { count: number; text: string }
/** Every question to the trade site, of any kind. */
let asked: { text: string; signal: AbortSignal }[]
let answers: boolean
/** The adjusted search gets no answer. */
let holdsAdjusted: boolean

const call = (name: string, ...input: unknown[]): Promise<CopiedItemState> =>
  (mocks.handlers.get(name.includes(':') ? name : `poe2CopiedItem:${name}`) as Handler)(
    { app: true },
    ...input
  )

/** The app opens, or opens again: the one of before is closed, and reads its last clipboard. */
async function open(saved?: string | null): Promise<void> {
  if (saved !== undefined) {
    await (saved === null
      ? rm(path.join(folder, FILE), { force: true })
      : writeFile(path.join(folder, FILE), saved))
  }
  const mine = (clipboard = { count: 1, text: '' })
  const ask = async (text: string, signal: AbortSignal): Promise<void> =>
    void asked.push({ text, signal })
  registerPoe2CopiedItem(
    { getUserDataDir: () => folder, getCurrent: async () => null, subscribe: () => () => {} },
    { onPhase: () => {}, inGame: { warmUp: async () => 'open', awaitItems: () => {} } },
    {
      judge: async () => ({ why: 'no-build' }) as never,
      wear: async () => ({ is: 'not-kept', why: 'which-character' }) as never,
      onPieces: () => {},
      onPlayed: () => {},
      isFollowing: () => true,
      isTest: false
    } as never,
    () => ({ count: () => mine.count, isPrivate: () => false, read: async () => mine.text }),
    null,
    {
      of: async (text, signal, tell) => {
        await ask(text, signal)
        if (answers) {
          tell(FOUND)
          return
        }
        await new Promise(() => {})
      },
      closer: async (text, _first, signal) => {
        await ask(text, signal)
        return null
      },
      adjusted: async (text, choice, signal) => {
        await ask(text, signal)
        if (holdsAdjusted) {
          await new Promise(() => {})
        }
        return answers
          ? { worth: FOUND as AdjustedWorth, chose: choice as AdjustChosen[], total: 0, ads: [] }
          : null
      },
      linesOf: async () => [],
      forSaleOf: async () => null,
      forgetSeen: async () => {},
      askedByAi: async () => null,
      paidFor: async () => null
    },
    createGameFront({
      inFront: () => 40,
      programs: async () => [{ pid: 40, name: 'PathOfExile.exe' }],
      isGame: isGameName
    })
  )
  await call('setOn', true)
}

/** As by Ctrl+C in the game: its card is on the screen. */
async function copy(name: string): Promise<CopiedItemState['card']> {
  clipboard.text = item(name)
  clipboard.count += 1
  return vi.waitFor(
    async () => {
      const { card } = await call('get')
      expect(card?.head.name).toBe(name)
      return card
    },
    { timeout: 3000 }
  )
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-site-'))
  asked = []
  answers = false
  holdsAdjusted = false
})
afterEach(async () => {
  await call('setOn', false)
  await rm(folder, { recursive: true, force: true, maxRetries: 5 })
})

it.each([
  ['new to the app', null],
  ['who had it on before there was a notice', '{"on":true}']
])('nothing is looked for until the notice is in sight, for one %s', async (_who, saved) => {
  await open(saved)
  expect(await call('get')).toMatchObject({ asksSite: true, siteUntold: true })
  const card = await copy('First')
  expect(card).not.toHaveProperty('asksWorth')
  await call('checkCloser', card!.id)
  await call('adjust', card!.id, CHOICE)
  expect(await call('linesToAdjust', card!.id)).toBeNull()
  // Turning it on in Settings is not having seen the notice.
  await call('setAsksSite', true)
  await copy('Second')
  await call('setOn', false)
  await open()
  await copy('Held')
  expect(asked).toEqual([])

  expect(await call('siteTold', 'shown')).toMatchObject({ siteUntold: true })
  expect(asked).toEqual([])
  expect(await call('siteTold', 'closed')).not.toHaveProperty('siteUntold')
  // The one on the screen needs no other copy.
  expect(asked.map(({ text }) => text)).toEqual([item('Held')])
  await call('setOn', false)
  await open()
  expect(await call('get')).not.toHaveProperty('siteUntold')
  await copy('Later')
  expect(asked.map(({ text }) => text)).toEqual([item('Held'), item('Later')])
})

it('nothing is looked for after it is turned off in the notice, also when the app opens again', async () => {
  await open(null)
  await copy('Held')
  await call('siteTold', 'shown')
  await call('setAsksSite', false)
  expect(await call('siteTold', 'closed')).toMatchObject({ asksSite: false })
  await copy('Ring')
  await call('setOn', false)
  await open()
  expect(await call('get')).toMatchObject({ asksSite: false })
  expect(await copy('Other')).not.toHaveProperty('asksWorth')
  expect(asked).toEqual([])
})

it('who had it off before there was a notice is told, and stays with it off', async () => {
  await open('{"on":false}')
  expect(await call('get')).toMatchObject({ asksSite: false, siteUntold: true })
  await call('siteTold', 'shown')
  expect(await call('siteTold', 'closed')).not.toHaveProperty('siteUntold')
  await copy('Ring')
  expect(asked).toEqual([])
})

it('the one on its way is stopped when it is turned off, also when that cannot be kept', async () => {
  await open('{"on":true,"told":"closed"}')
  await copy('Ring')
  expect(asked).toHaveLength(1)
  await mkdir(path.join(folder, `${FILE}.tmp`))
  await expect(call('setAsksSite', false)).rejects.toThrow()
  expect(asked[0].signal.aborted).toBe(true)
  expect(await call('get')).toMatchObject({ asksSite: false })
  await copy('Other')
  expect(asked).toHaveLength(1)
})

it('no closer look, adjusted search or search of a kept one goes out once it is off', async () => {
  answers = true
  await open('{"on":true,"told":"closed"}')
  const card = await copy('Ring')
  await call('checkCloser', card!.id)
  await call('adjust', card!.id, CHOICE)
  expect(asked).toHaveLength(3)
  const kept = (await call('poe2LastValues:get')) as unknown as {
    values: { card: { id: string } }[]
  }
  expect(kept.values).toHaveLength(1)
  asked = []
  await call('setAsksSite', false)
  await call('checkCloser', card!.id)
  await call('adjust', card!.id, CHOICE)
  expect(await call('linesToAdjust', card!.id)).toBeNull()
  await call('poe2LastValues:searchAgain', kept.values[0].card.id)
  expect(asked).toEqual([])
  await call('setAsksSite', true)
  await call('poe2LastValues:searchAgain', kept.values[0].card.id)
  expect(asked).toHaveLength(1)
})

it('an adjusted search on its way is stopped when it is turned off', async () => {
  answers = true
  await open('{"on":true,"told":"closed"}')
  const card = await copy('Ring')
  asked = []
  holdsAdjusted = true
  void call('adjust', card!.id, CHOICE)
  await vi.waitFor(() => expect(asked).toHaveLength(1))
  await call('setAsksSite', false)
  expect(asked[0].signal.aborted).toBe(true)
  expect((await call('get')).card).not.toHaveProperty('adjusted')
})
