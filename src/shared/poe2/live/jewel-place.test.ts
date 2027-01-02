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
const OTHER = SHIELD.replace('Glyph Heart', 'Pale Heart')
const ONLY_ONE = UNIQUE.replace('Limited to: 3', 'Limited to: 1')

it('puts a jewel that does the same anywhere in the first empty socket', () => {
  expect(place(HERALD, {})).toEqual(put(ONE))
  expect(place(HERALD, { [ONE]: SHIELD })).toEqual(put(TWO))
  expect(place(HERALD_IN_PORTUGUESE, {})).toEqual(put(ONE))
  expect(place(`${HERALD}\n15% increased Light Radius`, {})).toEqual(put(ONE))
  expect(place(HERALD, {}, { sockets: [] })).toEqual({ is: 'no-socket' })
})

it('asks the socket when what the jewel does depends on it, or the app does not know', () => {
  for (const text of [AROUND, TIMELESS, `${OTHER}\nPassivas no raio de alcance concedem 1`]) {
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

it('is the same jewel with a price, copied with its details, or after a change', () => {
  const has = { [TWO]: HERALD }
  const detailed = HERALD.replace(
    '4% increased Attack Speed',
    '{ Suffix Modifier "of Mastery" (Tier: 1) — Attack, Speed }\r\n4(2-4)% increased Attack Speed'
  )
  for (const text of [`${HERALD}\r\n--------\r\nNote: ~price 2 exalted`, detailed]) {
    expect(place(text, has)).toEqual({ is: 'already', slot: TWO })
  }
  // It never counts beside what it was.
  const renew = { is: 'renew', slot: TWO }
  expect(place(`${HERALD}\r\n--------\r\nCorrupted`, has)).toEqual(renew)
  expect(place(HERALD.replace('4% inc', '5% inc'), has)).toEqual(renew)
  // Another base is another jewel.
  expect(place(HERALD.replace('Emerald', 'Ruby'), has)).toEqual(put(ONE))
})

it('asks of another rare that only drew the same name, for most of its lines are others', () => {
  const has = { [TWO]: HERALD }
  const [first, second, third] = [
    ['4% increased Attack Speed', '9% increased Cast Speed'],
    ['14% increased Elemental Ailment Threshold', '11% increased maximum Mana'],
    ['Herald Skills deal 24% increased Damage', '7% increased Projectile Speed']
  ] as const
  const swapped = (...lines: readonly (readonly [string, string])[]): string =>
    lines.reduce((text, [from, to]) => text.replace(from, to), HERALD)
  const another = ask('same-name', [TWO, ONE, THREE])
  expect(place(swapped(first, second, third), has)).toEqual(another)
  expect(place(swapped(first, second), has)).toEqual(another)
  // One of them taken for another, or many more on it, and it is still the same.
  const renew = { is: 'renew', slot: TWO }
  expect(place(swapped(first), has)).toEqual(renew)
  const grown = `${HERALD}\r\n11% increased maximum Mana\r\n9% increased Cast Speed\r\n3% increased Spirit\r\n6% increased Area Damage`
  expect(place(grown, has)).toEqual(renew)
  // Without an empty one, which comes out is the question, as for any other.
  const full = { ...has, [ONE]: SHIELD, [THREE]: AROUND }
  expect(place(swapped(first, second), full)).toEqual(ask('full-sockets', [ONE, TWO, THREE]))
})

it('asks of one with the name of another and other lines, when nothing says how many there may be', () => {
  const unique = UNIQUE.replace('Limited to: 3\r\n--------\r\n', '')
  const has = { [TWO]: unique }
  const other = unique.replace('+6%', '+5%')
  expect(place(other, has)).toEqual(ask('same-name', [TWO, ONE, THREE]))
  expect(place(unique, has)).toEqual({ is: 'already', slot: TWO })
  const full = { ...has, [ONE]: SHIELD, [THREE]: AROUND }
  expect(place(other, full)).toEqual(ask('full-sockets', [ONE, TWO, THREE]))
})

it('counts by their group those that are limited by it', () => {
  const historic = (name: string, limit = 'Limited to: 1 Historic'): string =>
    TIMELESS.replace('Heroic Tragedy', name).replace('Radius:', `${limit}\r\nRadius:`)
  const has = { [TWO]: historic('Invented Tragedy') }
  expect(place(historic('Invented Hate'), has)).toEqual(ask('limit', [TWO]))
  // By the word of its own, when the limit was not copied.
  expect(place(historic('Invented Hate'), { [TWO]: TIMELESS })).toEqual(ask('limit', [TWO]))
  const pt = 'Limitado a: 1 Histórico'
  const had = { [TWO]: historic('Invented Tragedy', pt) }
  expect(place(historic('Invented Hate', pt), had)).toEqual(ask('limit', [TWO]))
  expect(place(historic('Invented Hate'), { [TWO]: SHIELD }).is).toBe('ask')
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
