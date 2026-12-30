import { describe, expect, it } from 'vitest'
import type { LikePart } from './likeness'
import { listedRange } from './listed-range'
import type { TradeQuery } from './trade-link'

const QUERY: TradeQuery = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
}
const MAIN: LikePart = { keys: ['main'], value: 100, worth: 6, says: ['the main line'] }
const line = (more: Partial<LikePart>): LikePart => ({
  keys: ['other'],
  value: 30,
  worth: 1,
  weak: 'nothing',
  says: ['the other line'],
  ...more
})
/** The cheap ones do not have the other line, and the dear ones do. */
const ask = (other: LikePart) =>
  listedRange(
    [100, 105, 110, 115, 400, 410, 420, 430, 440, 450].map((amount, at) => ({
      amount,
      currency: 'exalted',
      instant: true,
      seller: `${at}`,
      gives: { main: 100, ...(amount >= 400 && { other: 30 }) }
    })),
    (coin) => (coin === 'exalted' ? 1 : coin === 'divine' ? 350 : null),
    { like: [MAIN, other], query: QUERY, total: 200, isOwn: true, now: 0 }
  )

describe('a price that came from ones without a line of the item', () => {
  it.each([
    ['pays a little', line({ weak: 'little' })],
    ['is fractured, though it pays nothing', line({ isFractured: true })]
  ])('never closes when the line %s, even if most of those read have it', (_, other) => {
    const range = ask(other)
    expect(range).toMatchObject({ atLeast: true, trust: 'low' })
    expect(range?.lacks).toContainEqual({ is: 'line', text: 'the other line' })
    expect(range).not.toHaveProperty('sale')
  })

  it('closes when nobody pays for the line', () => {
    expect(ask(line({}))).not.toHaveProperty('atLeast')
  })
})

it('is little to be trusted when the first asks far less than the next', () => {
  const of = (first: number) =>
    listedRange(
      [first, 136, 138, 140].map((amount, at) => ({
        amount,
        currency: 'exalted',
        instant: true,
        seller: `${at}`
      })),
      (coin) => (coin === 'exalted' ? 1 : null),
      { total: 200, now: 0 }
    )
  expect(of(100)).toMatchObject({ low: 100, trust: 'low', why: 'spread' })
  expect(of(130)?.trust).toBe('medium')
})
