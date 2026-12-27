import { beforeEach, expect, it, vi } from 'vitest'
import { tradePage } from '../../../shared/poe2/web/trade-page'

const outside = vi.hoisted(() => vi.fn(async (_url: string) => undefined))
vi.mock('../sign-in/open-in-browser', () => ({ openInBrowser: outside }))
const { openTradeOutside } = await import('./trade-outside')
const { keepSellerLink } = await import('../trade-tools/seller-links')
const TRADE = 'https://www.pathofexile.com/trade2'

let now = Date.now()
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: (now += 60_000) })
  outside.mockClear()
})

it('a double click opens one window, and pressing again later opens another', async () => {
  await openTradeOutside(TRADE)
  await openTradeOutside(TRADE)
  expect(outside).toHaveBeenCalledOnce()
  vi.setSystemTime(now + 3_000)
  await openTradeOutside(TRADE)
  expect(outside).toHaveBeenCalledTimes(2)
})

it('one that did not open can be tried again at once', async () => {
  outside.mockRejectedValueOnce(new Error('no browser'))
  await expect(openTradeOutside(TRADE)).rejects.toThrow('no browser')
  await openTradeOutside(TRADE)
  expect(outside).toHaveBeenCalledTimes(2)
})

it('the button of one item opens the link that names who sells, which only main knows', async () => {
  const link = 'https://pathofexile2.com/trade/search/poe2/Pretend%20League/H4sI-_=='
  keepSellerLink(link, `${link}exact`)
  await openTradeOutside(tradePage(link)!)
  expect(outside).toHaveBeenCalledWith(`${link}exact`)
})
