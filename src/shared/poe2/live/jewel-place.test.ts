import { expect, it } from 'vitest'
import {
  AROUND,
  HERALD,
  HERALD_IN_BAG,
  HERALD_IN_PORTUGUESE,
  SHIELD,
  SMALL_SHIELD,
  TIMELESS,
  UNIQUE
} from '../../../main/poe2/live/own-jewels.test-support'
import { placeOfJewel } from './jewel-place'
import { jewelSlot, type JewelSlot } from './own-pieces'

const [ONE, TWO, THREE, FOUR] = [1, 2, 3, 4].map(jewelSlot) as [
  JewelSlot,
  JewelSlot,
  JewelSlot,
  JewelSlot
]
const place = (
  text: string,
  has: Partial<Record<JewelSlot, string>>,
  more: Partial<Parameters<typeof placeOfJewel>[0]> = {}
) =>
  placeOfJewel({
    text,
    isAllRead: true,
    sockets: [ONE, TWO, THREE],
    textIn: (slot) => has[slot],
    ...more
  })
const put = (slot: JewelSlot) => ({ is: 'put', slot })
const ask = (why: string, among: readonly JewelSlot[]) => ({ is: 'ask', why, among })
const ONLY_ONE = UNIQUE.replace('Limited to: 3', 'Limited to: 1')

it('puts a jewel that does the same anywhere in the first empty socket', () => {
  expect(place(HERALD, {})).toEqual(put(ONE))
  expect(place(HERALD, { [ONE]: SHIELD })).toEqual(put(TWO))
  expect(place(HERALD_IN_PORTUGUESE, {})).toEqual(put(ONE))
  expect(place(`${HERALD}\n15% increased Light Radius`, {})).toEqual(put(ONE))
  expect(place(HERALD, {}, { sockets: [] })).toEqual({ is: 'no-socket' })
})

it('asks the socket when what the jewel does depends on it, or the app does not know', () => {
  for (const text of [AROUND, TIMELESS, `${SHIELD}\nPassivas no raio de alcance concedem 1`]) {
    expect(place(text, { [TWO]: SHIELD })).toEqual(ask('which-socket', [ONE, THREE]))
    // There is only one it can be.
    expect(place(text, { [TWO]: SHIELD, [THREE]: SMALL_SHIELD })).toEqual(put(ONE))
  }
  const isAllRead = false
  expect(place(HERALD, {}, { isAllRead })).toEqual(ask('which-socket', [ONE, TWO, THREE]))
})

it('asks which one comes out when every socket has a jewel', () => {
  const full = { [ONE]: SHIELD, [TWO]: SMALL_SHIELD, [THREE]: AROUND }
  expect(place(HERALD, full)).toEqual(ask('full-sockets', [ONE, TWO, THREE]))
})

it('leaves the same jewel where it is', () => {
  const has = { [TWO]: HERALD }
  expect(place(HERALD_IN_BAG, has)).toEqual({ is: 'already', slot: TWO })
  // The same words twice in a row, of one that may repeat, are of the same one.
  expect(place(UNIQUE, { [TWO]: UNIQUE })).toEqual({ is: 'already', slot: TWO })
  expect(place(UNIQUE, { [TWO]: UNIQUE }, { isOneMore: true })).toEqual(put(ONE))
  // In a socket they no longer have, it is in none.
  expect(place(HERALD, { [FOUR]: HERALD })).toEqual(put(ONE))
})

it('never goes beyond how many the game allows, even with an empty socket', () => {
  const other = (text: string, n: number): string => text.replace('+6%', `+${n}%`)
  expect(place(ONLY_ONE, { [TWO]: other(ONLY_ONE, 5) })).toEqual(ask('limit', [TWO]))
  const sockets = [ONE, TWO, THREE, FOUR]
  const two = { [ONE]: other(UNIQUE, 3), [THREE]: other(UNIQUE, 4) }
  expect(place(UNIQUE, two, { sockets })).toEqual(put(TWO))
  const three = { ...two, [FOUR]: other(UNIQUE, 5) }
  expect(place(UNIQUE, three, { sockets })).toEqual(ask('limit', [ONE, THREE, FOUR]))
})
