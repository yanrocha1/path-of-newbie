import { expect, it } from 'vitest'
import { rangeWith, SLACKS } from './adjust-lines'

it.each([
  [21, 10, 18, 24],
  [92, 10, 82, 102],
  // A tenth of them is less than a point.
  [1, 20, 1, 1],
  [2, 10, 2, 2],
  [3, 20, 3, 3],
  [9, 20, 7, 11],
  [5.2, 10, 4.6, 5.8],
  [0.05, 10, 0.04, 0.06],
  [29.5, 10, 26, 33],
  [-12, 10, -14, -10],
  [80, 0, 80, 80]
] as const)('of %s with %s%%, asks from %s to %s', (value, slack, min, max) => {
  expect(rangeWith(value, slack)).toEqual({ min, max })
})

it('always has the item within it', () => {
  for (const slack of SLACKS) {
    for (const value of [0.01, 0.3, 1, 1.5, 7.25, 9.99, 10, 11.45, 235.2, 1999, -1, -3.5, -60]) {
      const { min, max } = rangeWith(value, slack)
      expect(min <= value && value <= max, `${value} with ${slack}`).toBe(true)
    }
  }
})
