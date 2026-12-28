import { expect, it } from 'vitest'
import { saleAdvice } from '../../../shared/poe2/copied-item'
import type { CopiedWorth, TradeQuery } from '../../../shared/poe2/trade'
import type { AskingForAi } from './asking-for-ai'
import { toldItemToSell } from './item-to-sell'

type Range = Extract<CopiedWorth, { is: 'range' }>
const range = (more: Partial<Range>): Range => ({
  is: 'range',
  low: 10,
  high: 14,
  currency: 'exalted',
  trust: 'medium',
  why: 'few-sellers',
  sellers: 4,
  total: 60,
  at: 0,
  league: 'Pretend League',
  search: {} as TradeQuery,
  ...more
})
const RING =
  'Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nItem Level: 75\n--------\n+90 to maximum Life'
const told = async (worth: Range): Promise<string> =>
  (await toldItemToSell(
    { item_to_sell: RING },
    {
      value: { askedByAi: async () => worth },
      asking: {} as AskingForAi,
      now: () => 0,
      league: 'Pretend League',
      why: () => ''
    }
  ))!.text

const SAYS = {
  price: /To list it: \d/,
  above: /list it above that and lower it little by little/,
  high: /start higher and lower it little by little/,
  leave: /not worth the time to list it/
} as const

it.each([
  ['price', { sale: { quick: 10, patient: 14 } }],
  ['high', { trust: 'low' }],
  ['above', { low: 9, high: 9, trust: 'low', why: 'only-worse', atLeast: true }],
  ['above', { low: 0.4, high: 0.4, trust: 'low', why: 'only-worse', atLeast: true }],
  ['leave', { low: 1, high: 1, glut: true, sale: { quick: 1, patient: 1 } }],
  ['leave', { low: 0.4, high: 0.7, sale: { quick: 0.4, patient: 0.7 } }],
  // The rate of this coin is not known.
  ['high', { currency: 'chaos', sale: { quick: 10, patient: 14 } }]
] as const)('tells the AI "%s", as the card tells the player', async (is, more) => {
  const worth = range(more)
  expect(saleAdvice(worth).is).toBe(is)
  const text = await told(worth)
  for (const [one, says] of Object.entries(SAYS)) {
    expect(says.test(text), one).toBe(one === is)
  }
})
