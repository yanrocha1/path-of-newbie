import { expect, it } from 'vitest'
import { shownAmount } from '../prices'
import { askingPrices, howToAsk } from './asking-price'
import type { CopiedItemCard } from './copied-item'

const card = (worth: object, more: object = {}): CopiedItemCard =>
  ({
    result: { answer: 'not-better' },
    worth: { is: 'range', currency: 'exalted', trust: 'high', total: 40, ...worth },
    ...more
  }) as unknown as CopiedItemCard

const also = (rate: number, low: number, high: number) => [
  { low: low * rate, high: high * rate, currency: 'exalted' }
]

it('gives one price to sell soon and one to wait, each as a person would type it', () => {
  expect(askingPrices(card({ low: 9.2, high: 14, sale: { quick: 9.2, patient: 14.3 } }))).toEqual({
    quick: 10,
    patient: 14,
    currency: 'exalted'
  })
  // The same number twice is one.
  expect(askingPrices(card({ low: 5, high: 5, sale: { quick: 4.6, patient: 5 } }))).toEqual({
    quick: 5,
    patient: null,
    currency: 'exalted'
  })
})

it('goes to the smallest coin where a whole one would change the price too much', () => {
  const divine = (quick: number, patient: number) =>
    askingPrices(
      card({
        low: quick,
        high: patient,
        currency: 'divine',
        also: also(300, quick, patient),
        sale: { quick, patient }
      })
    )
  expect(divine(1.4, 2)).toEqual({ quick: 420, patient: 600, currency: 'exalted' })
  expect(divine(8, 12)).toEqual({ quick: 8, patient: 12, currency: 'divine' })
})

it('says nothing where the card does not say that it is worth selling', () => {
  const range = { low: 10, high: 14, sale: { quick: 9, patient: 14 } }
  expect(askingPrices(card(range))).not.toBeNull()
  expect(askingPrices(card({ low: 10, high: 14, trust: 'low' }))).toBeNull()
  expect(askingPrices(card({ ...range, low: 0.2 }))).toBeNull()
  expect(askingPrices(card(range, { result: { answer: 'better' } }))).toBeNull()
  expect(askingPrices(card(range, { result: null }))).toBeNull()
  expect(askingPrices(card(range, { serves: { className: 'lich' } }))).toBeNull()
  expect(askingPrices(card({ is: 'looking' }))).toBeNull()
})

it('of what is worth more than all that came says to begin above it, and never gives a price', () => {
  const fromUp = card({ low: 9, high: 9, trust: 'low', why: 'only-worse', atLeast: true })
  expect(askingPrices(fromUp)).toBeNull()
  expect(howToAsk(fromUp)).toBe('above')
  expect(howToAsk(card({ low: 9, high: 14, trust: 'low', why: 'spread' }))).toBe('high')
  expect(howToAsk(card({ low: 9, high: 14, sale: { quick: 9, patient: 14 } }))).toBeNull()
  // It is worth more than those that ask for nearly nothing: nobody knows how much.
  expect(howToAsk(card({ low: 0.2, high: 0.2, trust: 'low', atLeast: true }))).toBe('above')
})

it('never lists it for less than the lowest number beside it, nor for far more', () => {
  const RATE = 357
  for (const currency of ['divine', 'exalted'] as const) {
    for (let low = 1; low < 40; low += 0.07) {
      const worth = {
        low,
        high: low * 1.2,
        currency,
        ...(currency === 'divine' && { also: also(RATE, low, low * 1.2) }),
        sale: { quick: low, patient: low * 1.2 }
      }
      const asks = askingPrices(card(worth))!
      const by = asks.currency === currency ? 1 : RATE
      expect(asks.quick).toBeGreaterThanOrEqual(shownAmount(low * by))
      expect(asks.patient ?? asks.quick).toBeGreaterThanOrEqual(asks.quick)
      expect(asks.quick).toBeLessThan(low * by * 1.1 + 1)
    }
  }
})

it('says how to begin where the coin has no rate to tell what it is worth', () => {
  const chaos = { low: 3, high: 4, currency: 'chaos', sale: { quick: 3, patient: 4 } }
  expect(askingPrices(card(chaos))).toBeNull()
  expect(howToAsk(card(chaos))).toBe('high')
})
