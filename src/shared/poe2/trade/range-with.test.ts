import { expect, it } from 'vitest'
import { rangeWith, SLACKS } from './adjust-lines'

it.each([
  // None of them lets by what is more than a tenth worse.
  [11, 10, 10, 12],
  [12, 10, 11, 13],
  [21, 10, 19, 23],
  [92, 10, 83, 101],
  // A tenth of them is less than a point.
  [1, 20, 1, 1],
  [2, 10, 2, 2],
  [3, 20, 3, 3],
  [9, 20, 8, 10],
  [5.2, 10, 4.7, 5.7],
  [0.05, 10, 0.05, 0.05],
  [29.5, 10, 27, 32],
  [12.5, 0, 12.5, 12.5],
  [-12, 10, -13, -11],
  [80, 0, 80, 80]
] as const)('of %s with %s%%, asks from %s to %s', (value, slack, min, max) => {
  expect(rangeWith(value, slack)).toEqual({ min, max })
})

it('always has the item within it, and nothing further from it than that', () => {
  for (const slack of SLACKS) {
    for (const value of [0.01, 0.3, 1, 1.5, 7.25, 9.99, 10, 11.45, 235.2, 1999, -1, -3.5, -60]) {
      const { min, max } = rangeWith(value, slack)
      const most = (Math.abs(value) * slack) / 100 + 1e-6
      expect(min <= value && value <= max, `${value} with ${slack}`).toBe(true)
      expect(value - min <= most && max - value <= most, `${value} with ${slack}`).toBe(true)
    }
  }
})
