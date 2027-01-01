import { expect, it } from 'vitest'
import type { CopiedItemCard, LastValue } from '../copied-item'
import type { Prices } from '../prices'
import { CURRENT_TRADE_LEAGUE } from '../trade'
import { itemsToShow } from './panel-content'

const PRICES: Prices = {
  is: 'ready',
  league: CURRENT_TRADE_LEAGUE,
  at: 0,
  rates: { exalted: 1, chaos: 10, divine: 200 },
  prices: {}
}
const kept = (id: string, worth: object | null, league = CURRENT_TRADE_LEAGUE): LastValue =>
  ({ card: { id, ...(worth && { worth: { is: 'range', ...worth } }) }, at: 5, league }) as LastValue
const VALUES = [
  kept('30 exalted', { low: 30, high: 30, currency: 'exalted' }),
  kept('1 divine', { low: 1, high: 1, currency: 'divine' }),
  kept('serves another build', null),
  kept('of another league', { low: 90, high: 90, currency: 'divine' }, 'An older league'),
  kept('5 chaos', { low: 5, high: 5, currency: 'chaos' })
]
const ids = (values: readonly LastValue[]): string[] => values.map(({ card }) => card.id)

it('puts the dearest first whatever the coin, and only what has a value in this league', () => {
  const { last, before } = itemsToShow({ id: 'new' } as CopiedItemCard, VALUES, PRICES)
  expect(last).toEqual({ card: { id: 'new' }, at: null })
  expect(ids(before)).toEqual(['1 divine', '5 chaos', '30 exalted'])
})

it('says no order when the rate of some coin is not known', () => {
  const { before, isDearestFirst } = itemsToShow({ id: 'new' } as CopiedItemCard, VALUES, {
    is: 'off'
  })
  expect(isDearestFirst).toBe(false)
  expect(ids(before)).toEqual(['30 exalted', '1 divine', '5 chaos'])
})

it('begins with the last one kept after the app starts again, and never says an item twice', () => {
  const { last, before } = itemsToShow(null, VALUES, PRICES)
  expect(last).toMatchObject({ card: { id: '30 exalted' }, at: 5 })
  expect(ids(before)).toEqual(['1 divine', '5 chaos'])
})
