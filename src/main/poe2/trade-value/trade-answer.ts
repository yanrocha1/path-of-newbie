import type { Answer, Listed, TradeQuery } from '../../../shared/poe2/trade'
import type { Found } from './trade-site'
import { BETWEEN_MS, type NotAnswered, type TradeTurns } from './trade-turns'

const MINUTE = 60_000

export function createTradeAnswers(
  { site, league, now, learn, limit }: TradeTurns,
  /** Given what was read, whole. */
  seen?: (raw: unknown) => void
) {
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
    const listed = await site.read(found, seen)
    const crooked = await learn('read', listed)
    return crooked || listed.is !== 'ok' ? crooked : { total: found.total, listed: listed.value }
  }
}

type Asked<T> = { readonly is: 'ok'; readonly value: T } | NotAnswered
/** Whoever asks through turns and a quota of their own. */
export type Asking = {
  readonly search: (query: TradeQuery) => Promise<Asked<Found>>
  readonly read: (found: Found) => Promise<Asked<readonly Listed[]>>
}

export const answersBy =
  (by: Asking) =>
  async (query: TradeQuery): Promise<Answer | NotAnswered> => {
    const found = await by.search(query)
    if (found.is !== 'ok') {
      return found
    }
    if (found.value.items.length === 0) {
      return { total: 0, listed: [] }
    }
    const listed = await by.read(found.value)
    return listed.is === 'ok' ? { total: found.value.total, listed: listed.value } : listed
  }
