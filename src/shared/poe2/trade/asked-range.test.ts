import { expect, it } from 'vitest'
import { rangeOf } from './asked-range'

const inExalted = (coin: string): number => (coin === 'divine' ? 400 : 1)
const from = (...asks: readonly number[]) =>
  rangeOf(
    asks.map((amount, at) => ({
      amount,
      currency: 'divine',
      instant: true,
      listedAt: null,
      seller: `Pretend#${at}`
    })),
    inExalted,
    { total: 60, isOwn: true }
  )?.range.low
const EIGHT = [20, 21, 22, 23, 24, 25, 26, 27] as const

it.each([
  [6, 6],
  [11, 12],
  [13, 13]
])('begins where eight agree, and not at the two far below them, %d and %d', (...two) => {
  expect(from(...two, ...EIGHT)).toBe(20)
  expect(from(two[0], ...EIGHT)).toBe(20)
})

it('begins at the cheap ones when they are three, near the rest, or when too few agree above', () => {
  expect(from(11, 12, 13, ...EIGHT)).toBe(11)
  expect(from(15, 16, ...EIGHT)).toBe(15)
  expect(from(11, 12, 20, 22, 25)).toBe(11)
})
