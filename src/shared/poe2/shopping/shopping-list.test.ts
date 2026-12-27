import { describe, expect, it } from 'vitest'
import { blockFor, blockStarts } from './level-blocks'
import { NOTHING } from './shopping-balance'
import {
  leftBeside,
  leftOf,
  marked,
  offerRefused,
  shoppingListIn,
  withOffer,
  type Offer,
  type ShoppingList,
  type ShoppingPiece
} from './shopping-list'

const LINK = 'https://pathofexile2.com/trade/search/poe2/Pretend/abc'
const offer = (id: string, cost: number): Offer => ({
  id,
  name: id,
  amount: cost,
  currency: 'divine',
  cost,
  link: LINK,
  text: 'Rarity: Rare',
  before: { life: 1 },
  after: { life: 2 },
  at: 1
})
const piece = (place: ShoppingPiece['place'], most = 10): ShoppingPiece => ({
  place,
  what: 'x',
  needs: [],
  why: 'y',
  old: 'z',
  levels: null,
  most,
  inSet: false,
  spares: null,
  status: 'planned',
  offer: null,
  paid: 0,
  isWorn: false,
  wasOn: null,
  mayWear: null
})
const LIST: ShoppingList = {
  version: 1,
  currency: 'divine',
  budget: 20,
  every: 15,
  block: 30,
  goal: 75,
  penalty: null,
  pieces: [piece('Ring 1'), piece('Ring 2'), piece('Belt')],
  balance: { has: NOTHING, asks: NOTHING },
  news: null,
  at: 5
}

describe('the money', () => {
  it('goes only with what is bought, and comes back with a press by mistake', () => {
    const waits = withOffer(LIST, 'Ring 1', offer('a', 8.1))
    expect([leftOf(waits), leftBeside(waits, null)]).toEqual([20, 11.9])
    const bought = marked(waits, { place: 'Ring 1', offer: 'a', as: 'bought' })!
    expect(leftOf(bought)).toBe(11.9)
    expect(marked(bought, { place: 'Ring 1', offer: 'a', as: 'bought' })).toBeNull()
    expect(leftOf(marked(bought, { place: 'Ring 1', offer: 'a', as: 'waiting' })!)).toBe(20)
  })

  it('never follows a press on an offer that is no longer there', () => {
    const other = withOffer(withOffer(LIST, 'Belt', offer('a', 5)), 'Belt', offer('b', 6))
    expect(marked(other, { place: 'Belt', offer: 'a', as: 'bought' })).toBeNull()
  })

  it('is not promised twice, nor to a third at once', () => {
    const one = withOffer(LIST, 'Ring 1', offer('a', 9))
    expect(offerRefused({ ...one, budget: 15 }, 'Belt', 7)).toBe('no-money')
    expect(offerRefused(one, 'Belt', 10.5)).toBe('over-price')
    expect(offerRefused(withOffer(one, 'Ring 2', offer('b', 1)), 'Belt', 1)).toBe('too-many')
  })
})

it('is the same after the disk, and drops a link that is not of the trade site', () => {
  const waits = withOffer(LIST, 'Ring 1', offer('a', 8))
  expect(shoppingListIn(JSON.parse(JSON.stringify(waits)))).toEqual(waits)
  const bad = withOffer(LIST, 'Ring 1', { ...offer('a', 8), link: 'https://evil.example/trade' })
  expect(shoppingListIn(bad)?.pieces[0]).toMatchObject({ offer: null, status: 'planned' })
  expect(shoppingListIn({ ...LIST, version: 2 })).toBeNull()
})

it('changes pieces by blocks, and goes on to the next when one is done', () => {
  const starts = blockStarts(null, 15)
  expect(starts).toEqual([15, 30, 45, 60, 75, 90])
  expect(blockFor(starts, 34, null)).toEqual({ at: 30, until: 45, isNow: true })
  expect(blockFor(starts, 34, 30)).toEqual({ at: 45, until: 60, isNow: false })
  expect(blockFor(starts, 95, 90)).toBeNull()
})
