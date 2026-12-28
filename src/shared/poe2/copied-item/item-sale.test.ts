import { expect, it } from 'vitest'
import type { ItemPrice } from '../prices'
import type { CopiedWorth } from '../trade/copied-worth'
import type { TradeQuery } from '../trade/trade-link'
import type { CopiedHead } from './item-text'
import { saleOf } from './item-sale'

const search = {} as TradeQuery
type Range = Extract<CopiedWorth, { is: 'range' }>
const range = (more: Partial<Range>): Range => ({
  is: 'range',
  low: 15,
  high: 25,
  currency: 'exalted',
  trust: 'high',
  why: 'many-near',
  sellers: 9,
  total: 180,
  at: 0,
  league: 'Pretend League',
  search,
  ...more
})
type Price = Extract<ItemPrice, { is: 'price' }>
const price = (more: Partial<Price>): Price => ({
  is: 'price',
  amount: 3,
  currency: 'exalted',
  uncertain: false,
  at: 0,
  league: 'Pretend League',
  ...more
})
const inExalted = (low: number, high: number) => ({
  also: [{ low, high, currency: 'exalted' as const }]
})
const DIVINE = { currency: 'divine', ...inExalted(3000, 5000) } as const

it.each([
  ['sell', range(DIVINE)],
  ['sell', range({ low: 1, high: 1.4 })],
  // By the least that is asked.
  ['leave', range({ low: 0.94, high: 8 })],
  // The person sees 1 Exalted.
  ['sell', range({ low: 0.95, high: 8 })],
  ['sell', range({ low: 30, high: 90, currency: 'chaos', ...inExalted(0.97, 3) })],
  ['sell', range({ low: 0.97, high: 2, currency: 'divine' })],
  ['leave', range({ low: 0.4, high: 1.2, ...DIVINE, ...inExalted(0.4, 200) })],
  // Low, and nobody can tell by how much.
  ['may-sell', range({ low: 0.2, high: 0.5, trust: 'low' })],
  ['may-sell', range({ low: 0.2, high: 0.5, trust: 'low', why: 'without-one' })],
  // Tens of them at next to nothing, and only their age in doubt.
  ['leave', range({ low: 0.2, high: 0.5, trust: 'low', why: 'old-ads', glut: true })],
  ['may-sell', range({ low: 0.2, high: 0.5, trust: 'low', why: 'old-ads' })],
  ['may-sell', range({ low: 0.2, high: 0.5, trust: 'low', why: 'spread', glut: true })],
  ['leave', range({ low: 0.2, high: 0.5, trust: 'medium' })],
  ['may-sell', range({ low: 0.2, high: 0.2, trust: 'low', why: 'only-worse', atLeast: true })],
  // Too few, or in coins nobody can compare: that they ask little says nothing.
  ['may-sell', range({ low: 0.2, high: 0.5, trust: 'low', why: 'few-sellers' })],
  ['may-sell', range({ low: 0.2, high: 0.5, trust: 'low', why: 'odd-coin' })],
  // Nobody agrees, and the last of them still sells.
  ['may-sell', range({ low: 0.2, high: 9, trust: 'low', why: 'spread' })],
  ['may-sell', range({ trust: 'low' })],
  ['sell', range({ trust: 'medium' })],
  ['leave', range({ glut: true })],
  // Without the rates of today.
  ['sell', range({ currency: 'divine' })],
  ['may-sell', range({ currency: 'chaos' })]
] as const)('%s by what others ask', (sale, worth) => {
  expect(saleOf({ worth, asksWorth: true })).toBe(sale)
})

it('says nothing of selling before the value comes, whatever is known of the name', () => {
  expect(saleOf({ asksWorth: true })).toBe('looking')
  for (const is of ['looking', 'queued'] as const) {
    expect(saleOf({ asksWorth: true, worth: { is, search }, price: price({}) })).toBe('looking')
  }
})

it.each(['none', 'no-price', 'failed', 'league'] as const)('knows no value with %s', (is) => {
  expect(saleOf({ asksWorth: true, worth: { is, search } })).toBe('unknown')
  // The price of the name is still one.
  expect(saleOf({ asksWorth: true, worth: { is, search }, price: price({}) })).toBe('sell')
})

it('goes by the price in the file for a unique and for a whole pile', () => {
  const of = (more: Partial<Price>, rarity: CopiedHead['rarity'] = 'normal') =>
    saleOf({ price: price(more), head: { rarity } })
  expect(saleOf({})).toBe('unknown')
  expect(saleOf({ price: { is: 'old' } })).toBe('unknown')
  expect(of({})).toBe('sell')
  expect(of({ uncertain: true })).toBe('may-sell')
  expect(of({ amount: null })).toBe('leave')
  expect(of({ amount: 0.4 })).toBe('leave')
  // Shown as 1 Exalted, alone or as the whole pile.
  expect(of({ amount: 0.97 })).toBe('sell')
  expect(of({ amount: 0.32, pile: 3 })).toBe('sell')
  expect(of({ amount: 0.31, pile: 3 })).toBe('leave')
  expect(of({ amount: 0.4, pile: 12 })).toBe('sell')
  expect(of({ amount: 0.4, uncertain: true })).toBe('unknown')
})

it.each([undefined, 'none', 'no-price', 'failed', 'wait'] as const)(
  'never says to leave a unique by what its name goes for, with %s',
  (is) => {
    const worth = is && ({ is, search, until: 0 } as CopiedWorth)
    const card = { head: { rarity: 'unique' }, price: price({ amount: 0.4 }) } as const
    expect(saleOf({ ...card, ...(worth && { worth }) })).toBe('unknown')
  }
)
