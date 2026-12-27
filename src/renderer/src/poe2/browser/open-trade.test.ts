import { afterEach, expect, it, vi } from 'vitest'
import type { TradeQuery } from '../../../../shared/poe2/trade'
import { GAME_PAGES } from './game-pages'
import { openTrade } from './open-trade'

const openOutside = vi.hoisted(() => vi.fn())
vi.mock('../screens/open-outside', () => ({ openOutside }))
afterEach(() => openOutside.mockClear())

const search: TradeQuery = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
}

it('opens the site, and a search already filled in', async () => {
  await openTrade()
  expect(openOutside).toHaveBeenLastCalledWith('https://pathofexile2.com/trade')
  await openTrade(search)
  expect(openOutside.mock.lastCall?.[0]).toMatch(
    /^https:\/\/pathofexile2\.com\/trade\/search\/poe2\//
  )
})

it('opens the site alone when the search does not fit in an address', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const noise = Array.from({ length: 4000 }, () => Math.random().toString(36)).join('')
  await openTrade({ ...search, name: noise })
  expect(openOutside).toHaveBeenLastCalledWith(GAME_PAGES.trade.url)
  log.mockRestore()
})
