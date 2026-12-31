import { expect, it, vi } from 'vitest'
import { headOfItem } from '../../../shared/poe2/copied-item'
import { inEnglish, item } from '../../../shared/poe2/copied-item/game-text.test-support'
import type { ItemPrice } from '../../../shared/poe2/prices'
import { priceAtHand } from './asking-worth'
import { createCopiedItemDesk } from './copied-item-desk'

const priced = (amount: number): ItemPrice => ({
  is: 'price',
  amount,
  currency: 'exalted',
  uncertain: false,
  at: 0,
  league: 'Pretend'
})
const GEM = item(inEnglish('Support Gems', 'Gem', "Pretend's Lineage"), ['Level: 1'])
const UNIQUE =
  'Item Class: Belts\nRarity: Unique\nPretend Bond\nHeavy Belt\n--------\nItem Level: 60'
const RARE = 'Item Class: Belts\nRarity: Rare\nDoom Bond\nHeavy Belt\n--------\nItem Level: 60'

function copy(text: string, before: ItemPrice | null) {
  let [soon, done] = [(): void => {}, (): void => {}]
  const coming = {
    soon: new Promise<void>((answer) => (soon = answer)),
    done: new Promise<void>((answer) => (done = answer))
  }
  const file = { price: before }
  const worthOf = vi.fn(async () => {})
  const desk = createCopiedItemDesk({
    judge: async () => ({ reading: null, why: 'which-character' }),
    build: async () => null,
    inEnglish: async (english) => ({ text: english, missed: [] }),
    asksWorth: () => true,
    worthOf,
    priceOf: () => file.price,
    priceOfStack: (english) => (english === RARE ? null : file.price),
    pricesComing: () => coming,
    changed: () => {}
  })
  desk.take(text)
  return { desk, file, worthOf, soon: () => soon(), done: () => done() }
}
const settled = (): Promise<void> => new Promise((done) => setTimeout(done, 5))

it('shows the card at once and its price when the file was read, without asking the site', async () => {
  const { desk, file, worthOf, soon, done } = copy(GEM, null)
  expect(desk.card()?.head.name).toBe("Pretend's Lineage")
  expect(desk.card()).not.toHaveProperty('price')
  file.price = priced(7)
  soon()
  done()
  await settled()
  expect(desk.card()).toMatchObject({ price: { amount: 7 } })
  // With what it had before, it would have gone to the trade site.
  expect(worthOf).not.toHaveBeenCalled()
})

it('takes the price there was when the file is late, and the new one when it comes', async () => {
  const { desk, file, worthOf, soon, done } = copy(UNIQUE, priced(3))
  expect(desk.card()).not.toHaveProperty('price')
  expect(worthOf).not.toHaveBeenCalled()
  soon()
  await settled()
  expect(desk.card()).toMatchObject({ price: { amount: 3 } })
  // What varies in a unique is only on the site.
  expect(worthOf).toHaveBeenCalledTimes(1)
  file.price = priced(5)
  done()
  await settled()
  expect(desk.card()).toMatchObject({ price: { amount: 5 } })
  expect(worthOf).toHaveBeenCalledTimes(1)
})

it('says nothing on the card of the next copy, and does not hold what has no price in the file', async () => {
  const { desk, worthOf, soon, done } = copy(UNIQUE, priced(3))
  desk.take(RARE)
  expect(worthOf).toHaveBeenCalledTimes(1)
  soon()
  done()
  await settled()
  expect(desk.card()?.head.name).toBe('Doom Bond')
  expect(desk.card()).not.toHaveProperty('price')
  expect(worthOf).toHaveBeenCalledTimes(1)
})

it('asks nothing of the site for a unique that is always the same, once it has a price', () => {
  const card = (price: ItemPrice | null) =>
    priceAtHand(
      { priceOf: () => price, isFixed: () => true, asksWorth: () => true },
      UNIQUE,
      headOfItem(UNIQUE),
      true
    )
  expect(card(priced(3))).toEqual({ price: priced(3) })
  // An old price is no answer.
  expect(card({ is: 'old' })).toMatchObject({ asksWorth: true })
  expect(card(null)).toEqual({ asksWorth: true })
})
