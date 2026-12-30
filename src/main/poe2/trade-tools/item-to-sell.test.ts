import { expect, it, vi } from 'vitest'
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
const toldOf = async (text: string, askedByAi: () => Promise<CopiedWorth>): Promise<string> =>
  (await toldItemToSell(
    { item_to_sell: text },
    {
      value: { askedByAi },
      asking: {} as AskingForAi,
      now: () => 0,
      league: 'Pretend League',
      why: () => ''
    }
  ))!.text
const told = (worth: Range): Promise<string> => toldOf(RING, async () => worth)

const SAYS = {
  price: /To list it: \d/,
  above: /list it above that and lower it little by little/,
  below: /list it below that and lower it little by little/,
  high: /start higher and lower it little by little/,
  leave: /not worth the time to list it/
} as const

it.each([
  ['price', { sale: { quick: 10, patient: 14 } }],
  ['high', { trust: 'low' }],
  ['above', { low: 9, high: 9, trust: 'low', why: 'only-worse', atLeast: true }],
  ['above', { low: 0.4, high: 0.4, trust: 'low', why: 'only-worse', atLeast: true }],
  ['below', { trust: 'low', why: 'old-ads', atMost: true }],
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

it('says to the AI that they are worse only when they are', async () => {
  const from = { trust: 'low', why: 'spread', atLeast: true } as const
  const spread = await told(range(from))
  expect(spread).toMatch(/prices far apart/)
  expect(spread).not.toMatch(/worse than it/)
  expect(await told(range({ ...from, why: 'few-sellers' }))).not.toMatch(/worse than it/)
  expect(await told(range({ ...from, ofWorse: true }))).toMatch(/worse than it/)
})

it('says of a pile without a price that it has no ads, and asks the site nothing', async () => {
  const askedByAi = vi.fn()
  const said = await toldOf(
    'Item Class: Stackable Currency\nRarity: Currency\nPretend Catalyst\n--------\nStack Size: 7/20',
    askedByAi
  )
  expect(said).toMatch(/comes in piles, so it has no ads\. The app has no price of today/)
  expect(askedByAi).not.toHaveBeenCalled()
})

it('says of what is bound to the account that it cannot be sold, and asks the site nothing', async () => {
  const askedByAi = vi.fn()
  const WAYSTONE =
    'Item Class: Waystones\nRarity: Normal\nWaystone (Tier 15)\n--------\nItem Level: 80'
  for (const text of [RING, WAYSTONE]) {
    expect(await toldOf(`${text}\n--------\nAccount Bound`, askedByAi)).toMatch(/cannot be sold/)
  }
  expect(askedByAi).not.toHaveBeenCalled()
})

it('hears "up to" as the most it is worth, and never as a range', async () => {
  const text = await told(range({ trust: 'low', why: 'old-ads', atMost: true }))
  expect(text).toContain('worth at most 14 exalted')
  expect(text).not.toContain('10 to 14')
})

it('hears what a few that have what it has ask, in their own coin', async () => {
  const text = await told(
    range({ atLeast: true, trust: 'low', closest: { low: 3, high: 4, currency: 'divine' } })
  )
  expect(text).toContain('The ones most like it ask 3 to 4 divine')
})
