// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { headOfItem } from '../../../../shared/poe2/copied-item'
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
import { useOwnPieces } from './own-pieces-store'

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
async function copy(text: string): Promise<void> {
  copies += 1
  useCopiedItem.setState({ state: { on: true, broken: false, card: card(`c${copies}`, text) } })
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
  useJewels.setState({ recent: null, news: null })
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

it('places it at once in the only empty socket, and asks among several', async () => {
  useShellPlace.setState({ tab: 'tree', view: 'tabs', bringing: true })
  await placeJewel(card('a', jewel('First')))
  expect(useJewels.getState().choosing?.name).toBe('First')
  // Nothing stays over the sockets it asks about.
  expect(useShellPlace.getState()).toMatchObject({ tab: 'tree', bringing: false })
  await actOnSocket('playing-socket', 3)
  expect(inSockets()).toEqual({ 'Jewel 3': 'First' })
  expect(useJewels.getState().choosing).toBeNull()
  await actOnSocket('playing-socket', 1)
  await copy(jewel('Second'))
  closeSocket()
  await placeJewel(card('b', jewel('Third')))
  expect(inSockets()).toEqual({ 'Jewel 3': 'First', 'Jewel 1': 'Second', 'Jewel 2': 'Third' })
  // All full: it asks which one gives its place.
  await placeJewel(card('c', jewel('Fourth')))
  expect(useJewels.getState().choosing?.name).toBe('Fourth')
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
