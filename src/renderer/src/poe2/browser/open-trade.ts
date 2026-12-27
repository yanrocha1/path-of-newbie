import { tradeLink, type TradeQuery } from '../../../../shared/poe2/trade'
import { openOutside } from '../screens/open-outside'
import { GAME_PAGES } from './game-pages'

/** The one way of every button to the trade site: always in the person's own browser, never in the
 *  app. With a search, it comes filled in. Never call it without a press. */
export async function openTrade(search?: TradeQuery): Promise<void> {
  let address: string = GAME_PAGES.trade.url
  if (search) {
    try {
      address = await tradeLink(search)
    } catch (error) {
      console.error('[poe2] the trade search did not fit in an address', error)
    }
  }
  openOutside(address)
}
