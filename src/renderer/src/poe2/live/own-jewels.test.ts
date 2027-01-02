// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  headOfItem,
  type CopiedItemCard,
  type CopiedKept
} from '../../../../shared/poe2/copied-item'
import {
  jewelSlot,
  LIVE_OFF,
  NO_PIECES,
  type OwnPieces,
  type WornPiece
} from '../../../../shared/poe2/live'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useShellPlace } from '../shell/shell-place'
import { useLive } from './live-store'
import { actOnSocket, closeSocket, placeJewel, useJewels } from './own-jewels'
import { actOnJewels } from './own-jewels-view'
import { keptByCopying, useOwnPieces } from './own-pieces-store'

const jewel = (name: string, ...more: string[]): string =>
  [
    'Item Class: Jewels',
    'Rarity: Rare',
    name,
    'Ruby',
    '--------',
    ...more,
    '5% increased Damage'
  ].join('\r\n')
const card = (id: string, text: string) =>
  ({ id, text, head: headOfItem(text), missed: [], result: null }) as never
let copies = 0
async function copy(text: string, kept?: CopiedKept): Promise<void> {
  copies += 1
  const copied = { ...(card(`c${copies}`, text) as CopiedItemCard), ...(kept && { kept }) }
  useCopiedItem.setState({ state: { on: true, broken: false, card: copied } })
  await settled()
}
const settled = (): Promise<unknown> => vi.advanceTimersByTimeAsync(10)
const inSockets = (): Record<string, string> =>
  Object.fromEntries(
    useOwnPieces
      .getState()
      .pieces.jewels.map(({ slot, text }) => [slot, headOfItem(text).name ?? ''])
  )

function keep(pieces: OwnPieces): Promise<OwnPieces> {
  useOwnPieces.setState({ pieces })
  return Promise.resolve(pieces)
}
beforeEach(() => {
  vi.useFakeTimers()
  const nodes = Object.fromEntries(
    [1, 2, 3, 4, 9].map((id) => [id, { id, kind: id === 9 ? 'small' : 'jewel', edges: [] }])
  )
  const now = (): OwnPieces => useOwnPieces.getState().pieces
  vi.stubGlobal('api', undefined)
  Object.assign(window, {
    api: {
      poe2Engine: { getTreeData: async () => ({ nodes }) },
      poe2Live: {
        wear: async (worn: readonly WornPiece[]) =>
          keep({
            ...now(),
            jewels: [
              ...now().jewels.filter(({ slot }) => !worn.some((one) => one.slot === slot)),
              ...(worn as OwnPieces['jewels'])
            ]
          }),
        takeOff: async (slots: readonly string[]) =>
          keep({ ...now(), jewels: now().jewels.filter(({ slot }) => !slots.includes(slot)) })
      }
    }
  })
  useOwnPieces.setState({ pieces: { ...NO_PIECES, whose: 'character', character: 'ana' } })
  // The fourth socket of the tree is not of the character.
  const character = { level: 40, taken: [9, 1, 2, 3], source: 'game-log', at: '' } as const
  useLive.setState({ state: { ...LIVE_OFF, on: true, character } })
  closeSocket()
  useJewels.setState({ choosing: null, later: [], recent: null, news: null })
})
afterEach(() => vi.useRealTimers())

it('fills one socket after the other, and the same jewel copied twice counts once', async () => {
  await actOnSocket('playing-socket', 1)
  await copy(jewel('One'))
  await copy(jewel('One'))
  await copy(jewel('Two'))
  await copy(jewel('Three'))
  expect(inSockets()).toEqual({ 'Jewel 1': 'One', 'Jewel 2': 'Two', 'Jewel 3': 'Three' })
  expect(useJewels.getState().open).toBeNull()
  await copy(jewel('Four'))
  expect(Object.keys(inSockets())).toHaveLength(3)
})

it('goes on waiting over what is no jewel or is not identified, and ends by itself', async () => {
  await actOnSocket('playing-socket', 2)
  await copy('Item Class: Rings\r\nRarity: Rare\r\nDoom Loop\r\nSapphire Ring')
  await copy('Item Class: Jewels\r\nRarity: Rare\r\nRuby\r\n--------\r\nUnidentified')
  expect(inSockets()).toEqual({})
  expect(useJewels.getState()).toMatchObject({
    open: { socket: 2, waits: 'empty' },
    news: { is: 'unidentified' }
  })
  await vi.advanceTimersByTimeAsync(5 * 60_000)
  expect(useJewels.getState().open).toBeNull()
  await copy(jewel('Late'))
  expect(inSockets()).toEqual({})
})

it('swaps only the socket asked for, and offers the jewel copied a moment ago', async () => {
  await useOwnPieces.setState({
    pieces: {
      ...useOwnPieces.getState().pieces,
      jewels: [{ slot: jewelSlot(1), text: jewel('Old') }]
    }
  })
  await copy(jewel('New'))
  expect(inSockets()).toEqual({ 'Jewel 1': 'Old' })
  await actOnSocket('playing-socket', 1)
  expect(useJewels.getState().open?.waits).toBeNull()
  await actOnSocket('playing-socket-swap', 1)
  await actOnSocket('playing-socket-recent', 1)
  expect(inSockets()).toEqual({ 'Jewel 1': 'New' })
  expect(useJewels.getState().open).toBeNull()
  await actOnSocket('playing-socket-empty', 1)
  expect(inSockets()).toEqual({})
  // Not theirs: a click there does nothing.
  await actOnSocket('playing-socket', 4)
  expect(useJewels.getState().open?.socket).toBe(1)
})

it('places it at once in an empty socket, and asks which one comes out when all are full', async () => {
  useShellPlace.setState({ tab: 'tree', view: 'tabs', bringing: true })
  await placeJewel(card('a', jewel('First')))
  await placeJewel(card('b', jewel('Second')))
  await placeJewel(card('c', jewel('Third')))
  const full = { 'Jewel 1': 'First', 'Jewel 2': 'Second', 'Jewel 3': 'Third' }
  expect(inSockets()).toEqual(full)
  expect(useShellPlace.getState().bringing).toBe(true)
  await placeJewel(card('d', jewel('Fourth')))
  expect(inSockets()).toEqual(full)
  expect(useJewels.getState().choosing).toMatchObject({
    name: 'Fourth',
    asks: { why: 'full-sockets', among: [1, 2, 3] }
  })
  // Nothing stays over the sockets it asks about.
  expect(useShellPlace.getState()).toMatchObject({ tab: 'tree', bringing: false })
  await actOnSocket('playing-socket', 2)
  expect(inSockets()).toEqual({ ...full, 'Jewel 2': 'Fourth' })
  expect(useJewels.getState().choosing).toBeNull()
})

it('asks the socket of a jewel that depends on it, and only among those that answer', async () => {
  const jewels = [{ slot: jewelSlot(1), text: jewel('Old') }]
  useOwnPieces.setState({ pieces: { ...useOwnPieces.getState().pieces, jewels } })
  await placeJewel(card('a', jewel('Around', 'Radius: Large')))
  expect(useJewels.getState().choosing?.asks).toEqual({ why: 'which-socket', among: [2, 3] })
  await actOnSocket('playing-socket', 1)
  expect(inSockets()).toEqual({ 'Jewel 1': 'Old' })
  await actOnSocket('playing-socket', 3)
  expect(inSockets()).toEqual({ 'Jewel 1': 'Old', 'Jewel 3': 'Around' })
})

it('puts a jewel that changed where it was, and asks of one with a line nobody knows', async () => {
  const jewels = [{ slot: jewelSlot(2), text: jewel('Old') }]
  useOwnPieces.setState({ pieces: { ...useOwnPieces.getState().pieces, jewels } })
  await placeJewel(card('a', `${jewel('Old')}\r\nCorrupted`))
  expect(inSockets()).toEqual({ 'Jewel 2': 'Old' })
  expect(useOwnPieces.getState().pieces.jewels[0]?.text).toContain('Corrupted')
  const odd = { ...(card('b', jewel('Odd')) as CopiedItemCard), hasOddLines: true } as const
  await placeJewel(odd)
  expect(useJewels.getState().choosing?.asks).toEqual({ why: 'which-socket', among: [1, 3] })
})

it('asks again when another jewel goes in meanwhile, and never offers to put it over that one', async () => {
  const put = (id: number, name: string): unknown =>
    window.api.poe2Live.wear([{ slot: jewelSlot(id), text: jewel(name) }], 'ana')
  await placeJewel(card('a', jewel('Around', 'Radius: Large')))
  expect(useJewels.getState().choosing?.asks.among).toEqual([1, 2, 3])
  // Another one, copied twice.
  await put(1, 'Second')
  expect(useJewels.getState().choosing?.asks.among).toEqual([2, 3])
  await actOnSocket('playing-socket', 1)
  expect(inSockets()).toEqual({ 'Jewel 1': 'Second' })
  await put(2, 'Third')
  // One is left, and it is still their click that puts it there.
  expect(useJewels.getState().choosing?.asks).toEqual({ why: 'which-socket', among: [3] })
  await put(3, 'Fourth')
  expect(useJewels.getState().choosing).toBeNull()
  // With all of them full, those that were there when it was asked still answer.
  await placeJewel(card('b', jewel('Fifth')))
  await put(2, 'Sixth')
  expect(useJewels.getState().choosing?.asks).toEqual({ why: 'full-sockets', among: [1, 3] })
  await put(1, 'Fifth')
  expect(useJewels.getState().choosing).toBeNull()
})

const asked = (): unknown => {
  const { choosing } = useJewels.getState()
  return choosing && [choosing.name, choosing.asks.among]
}

it('asks of two jewels copied in a row, one at a time', async () => {
  const around = (name: string): string => jewel(name, 'Radius: Large')
  const why = { is: 'not-kept', why: 'which-socket' } as const
  await copy(around('First'), why)
  await copy(around('Second'), why)
  await copy(around('Third'), why)
  // The same one again is no other question, and the newest copy of it is what goes in.
  await copy(`${around('Second')}\r\nCorrupted`, why)
  expect(asked()).toEqual(['First', [1, 2, 3]])
  await actOnSocket('playing-socket', 2)
  // What came of the first is still said, with its Undo.
  expect(useJewels.getState().news).toMatchObject({ is: 'placed', name: 'First' })
  expect(asked()).toEqual(['Second', [1, 3]])
  await actOnSocket('playing-socket', 3)
  expect(useOwnPieces.getState().pieces.jewels.at(-1)?.text).toContain('Corrupted')
  expect(asked()).toEqual(['Third', [1]])
  actOnJewels({ name: 'playing-socket-close' })
  expect(asked()).toBeNull()
  expect(inSockets()).toEqual({ 'Jewel 2': 'First', 'Jewel 3': 'Second' })
})

it('still asks of the second when the first took the only socket, and forgets both with another character', async () => {
  const character = { level: 40, taken: [9, 1], source: 'game-log', at: '' } as const
  useLive.setState({ state: { ...LIVE_OFF, on: true, character } })
  const { pieces } = useOwnPieces.getState()
  useOwnPieces.setState({
    pieces: { ...pieces, jewels: [{ slot: jewelSlot(1), text: jewel('Old') }] }
  })
  await placeJewel(card('a', jewel('First')))
  await placeJewel(card('b', jewel('Second')))
  await actOnSocket('playing-socket', 1)
  expect(inSockets()).toEqual({ 'Jewel 1': 'First' })
  expect(asked()).toEqual(['Second', [1]])
  await placeJewel(card('c', jewel('Third')))
  useOwnPieces.setState({ pieces: { ...NO_PIECES, whose: 'character', character: 'bia' } })
  expect(asked()).toBeNull()
  expect(useJewels.getState().later).toEqual([])
})

it('goes to the next question when the person leaves one or lets it end', async () => {
  const around = (name: string): string => jewel(name, 'Radius: Large')
  for (const name of ['First', 'Second', 'Third']) {
    await placeJewel(card(name, around(name)))
  }
  actOnJewels({ name: 'playing-socket-close' })
  expect(asked()).toEqual(['Second', [1, 2, 3]])
  await vi.advanceTimersByTimeAsync(5 * 60_000)
  expect(asked()).toEqual(['Third', [1, 2, 3]])
  // One that has nowhere to ask about goes straight in, and the question stays.
  await placeJewel(card('d', jewel('Plain')))
  expect(asked()).toEqual(['Third', [2, 3]])
  await vi.advanceTimersByTimeAsync(5 * 60_000)
  expect(asked()).toBeNull()
})

it('says what an Undo could not put back, for another piece is there by now', async () => {
  const pieces = useOwnPieces.getState().pieces
  await placeJewel(card('a', jewel('New')))
  window.api.poe2Live.undoWear = async () => ({ ...pieces, notBack: ['Old', 'Older'] })
  actOnJewels({ name: 'playing-unwear' })
  await settled()
  expect(useJewels.getState().news).toEqual({ is: 'taken', name: 'Old, Older', of: 'a' })
  expect(useOwnPieces.getState().notBack).toEqual({ card: 'a', names: ['Old', 'Older'] })
  await vi.advanceTimersByTimeAsync(12_000)
  expect(useOwnPieces.getState().notBack).toBeNull()
})

it('opens the choice by itself when copying twice could not say the socket', async () => {
  const jewels = [1, 2, 3].map((id) => ({ slot: jewelSlot(id), text: jewel(`Old ${id}`) }))
  useOwnPieces.setState({ pieces: { ...useOwnPieces.getState().pieces, jewels } })
  await copy(jewel('New'), { is: 'not-kept', why: 'full-sockets' })
  expect(useJewels.getState().choosing?.asks.why).toBe('full-sockets')
  closeSocket()
  // Said again by main, the same card does not open it again.
  const { state } = useCopiedItem.getState()
  useCopiedItem.setState({ state: { ...state!, card: { ...state!.card! } } })
  await settled()
  expect(useJewels.getState().choosing).toBeNull()
  await copy(jewel('Other'), { is: 'not-kept', why: 'no-socket' })
  expect(useJewels.getState().choosing).toBeNull()
})

it('tells on the tree of a jewel put there by copying, and takes back that one only once', async () => {
  const slot = jewelSlot(1)
  const undoWear = vi.fn(async () => useOwnPieces.getState().pieces)
  window.api.poe2Live.undoWear = undoWear
  const kept = { is: 'kept', slot, instead: [], already: false, character: 'ana' } as const
  await copy(jewel('New'), kept)
  keptByCopying(useCopiedItem.getState().state!.card!)
  expect(useJewels.getState().news).toMatchObject({ is: 'placed', name: 'New' })
  actOnJewels({ name: 'playing-unwear' })
  actOnJewels({ name: 'playing-unwear' })
  await settled()
  expect(undoWear.mock.calls).toEqual([['ana', { slot, text: jewel('New') }]])
  expect(useJewels.getState().news).toBeNull()
  await copy(jewel('New'), { ...kept, already: true })
  expect(useJewels.getState().news).toBeNull()
})

it('leaves a jewel in its socket when the person says again that they wear it', async () => {
  const jewels = [
    { slot: jewelSlot(1), text: jewel('One') },
    { slot: jewelSlot(2), text: jewel('Two') }
  ]
  useOwnPieces.setState({ pieces: { ...useOwnPieces.getState().pieces, jewels } })
  await placeJewel(card('a', jewel('One')))
  expect(inSockets()).toEqual({ 'Jewel 1': 'One', 'Jewel 2': 'Two' })
  expect(useJewels.getState().news?.is).toBe('elsewhere')
})

it('puts nothing on the character the game shows in the middle of the wait', async () => {
  await actOnSocket('playing-socket', 1)
  const { pieces } = useOwnPieces.getState()
  useOwnPieces.setState({ pieces: { ...pieces, whose: 'unsure', character: null } })
  useOwnPieces.setState({ pieces: { ...pieces, character: 'rui' } })
  await copy(jewel('One'))
  expect(inSockets()).toEqual({})
  expect(useJewels.getState().open).toBeNull()
})

it('says that a jewel did not come out when another character is there by then', async () => {
  const { pieces } = useOwnPieces.getState()
  useOwnPieces.setState({
    pieces: { ...pieces, jewels: [{ slot: jewelSlot(1), text: jewel('One') }] }
  })
  window.api.poe2Live.takeOff = async () => ({ ...pieces, character: 'rui' })
  await actOnSocket('playing-socket-empty', 1)
  expect(useJewels.getState().news?.is).toBe('failed')
})

it('offers no way back to a jewel once another piece was put on after it', async () => {
  await actOnSocket('playing-socket', 1)
  await copy(jewel('One'))
  expect(useJewels.getState().news?.is).toBe('placed')
  const ring = {
    slot: 'Ring 1',
    name: 'Doom Loop',
    base: null,
    kind: 'ring',
    rarity: 'rare'
  } as const
  useOwnPieces.setState({ pieces: { ...useOwnPieces.getState().pieces, worn: [ring] } })
  expect(useJewels.getState().news).toBeNull()
})
