import type { Answer, TradeQuery } from '../../../shared/poe2/trade'
import type { Found } from './trade-site'
import { BETWEEN_MS, type NotAnswered, type TradeTurns } from './trade-turns'

const MINUTE = 60_000

export function createTradeAnswers({ site, league, now, learn, limit }: TradeTurns) {
  /** Not finished, because another copy came: the same item copied again goes on from here. */
  let unread: { readonly key: string; readonly found: Found; readonly until: number } | null = null

  /** One search and its reading. Null when the person copied another item in the middle. */
  return async function answerTo(
    search: TradeQuery,
    key: string,
    signal: AbortSignal
  ): Promise<Answer | NotAnswered | null> {
    let found = unread?.key === key && unread.until > now() ? unread.found : null
    unread = null
    if (!found) {
      // Kept before the question, so not even a crash in the middle asks twice in a row.
      await limit({ search: now() + BETWEEN_MS })
      // Let finish even when the person copies another: what the site says of its limits is in the answer.
      const answer = await site.search(search, league)
      const wrong = await learn('search', answer)
      if (wrong || answer.is !== 'ok') {
        return wrong
      }
      found = answer.value
    }
    if (found.items.length === 0) {
      return { total: 0, listed: [] }
    }
    if (signal.aborted) {
      unread = { key, found, until: now() + MINUTE }
      return null
    }
    const listed = await site.read(found)
    const crooked = await learn('read', listed)
    return crooked || listed.is !== 'ok' ? crooked : { total: found.total, listed: listed.value }
  }
}
