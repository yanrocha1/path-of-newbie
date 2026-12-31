// @orca-isolated-worker: the door keeps whoever opened it last, and copied-list-ipc.test.ts opens it.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import {
  NO_COPIES,
  POE2_COPIED_LIST_CHANNELS,
  type CopiedItemState
} from '../../../shared/poe2/copied-item'
import { APP_TOOLS } from '../../../shared/poe2/app-tools'
import { APP_TOOL_DEFINITIONS } from '../app-tool-list'
import type { LiveForCopied } from '../live/live-for-copied'
import { createGameFront } from '../live/game-front'
import { registerPoe2CopiedItem } from './copied-item-ipc'
import { askCopiedOrder, setCopiedOrder } from './copied-list-door'

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (event: object, input?: unknown) => Promise<unknown>>()
}))
vi.mock('../../../shared/poe2/copied-item/copied-list-on', () => ({ COPIED_LIST_ON: false }))
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, handler: never) => mocks.handlers.set(channel, handler) }
}))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: () => true,
  sendToTrustedUIRenderer: () => {}
}))
vi.mock('../windows/glance-window', () => ({ showApp: () => {} }))
vi.mock('../windows/poe2-windows', () => ({
  showCopiedItem: () => {},
  onCopiedItemAct: () => {},
  feedWholeSearch: () => {},
  copyOpensWhole: () => false
}))

let folder = ''
afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 5 }))

it('without the list, answers a copied item as ever, and keeps, measures and offers nothing of it', async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-no-list-'))
  const list = {
    stand: vi.fn(async () => ({ key: 'bow', owner: 'ana', level: 30, why: null })),
    judge: vi.fn(async () => ({ of: null, build: null })),
    onStanding: vi.fn(),
    mayTellAi: () => true
  } satisfies LiveForCopied['list']
  const ask = (channel: string, input?: unknown): Promise<unknown> =>
    mocks.handlers.get(channel)!({ sender: { once: () => {} } }, input)
  const card = async () =>
    ((await ask('poe2CopiedItem:get')) as CopiedItemState | undefined)?.card ?? null
  let copies = 1
  // Test files share the door: what matters is that nothing was put in it here.
  const untouched = { ...NO_COPIES }
  setCopiedOrder(async () => untouched)
  registerPoe2CopiedItem(
    {
      getUserDataDir: () => folder,
      getCurrent: async () => null,
      subscribe: () => () => {}
    },
    { onPhase: () => {}, inGame: { warmUp: async () => 'open', awaitItems: () => {} } },
    {
      judge: async () => ({ of: null, build: null, worn: 'Ring 1' }),
      wear: async () => ({ is: 'not-kept', why: 'failed' }),
      onPieces: () => {},
      onPlayed: () => {},
      list
    },
    () => ({
      count: () => copies,
      isPrivate: () => false,
      read: async () =>
        'Item Class: Rings\nRarity: Rare\nPretend Loop\nIron Ring\n--------\n+5 to Strength'
    }),
    null,
    null,
    createGameFront({
      inFront: () => 40,
      programs: async () => [{ pid: 40, name: 'PathOfExile.exe' }],
      isGame: () => true
    })
  )
  expect(await card()).toBeNull()
  copies += 1
  await vi.waitFor(async () => expect((await card())?.result?.answer).toBe('same'), 3000)
  await ask(POE2_COPIED_LIST_CHANNELS.watch, true)
  expect(await ask(POE2_COPIED_LIST_CHANNELS.get)).toEqual(NO_COPIES)
  expect([list.stand, list.judge, list.onStanding].map(({ mock }) => mock.calls)).toEqual([
    [],
    [],
    []
  ])
  await ask('poe2CopiedItem:setOn', false)

  expect(await askCopiedOrder(AbortSignal.timeout(1000))).toBe(untouched)
  const offered = APP_TOOL_DEFINITIONS.map(({ name }) => name)
  expect(offered).not.toContain('rank_copied_items')
  expect(offered).toContain('review_items')
  expect([...APP_TOOLS].toSorted()).toEqual([...offered].toSorted())
})
