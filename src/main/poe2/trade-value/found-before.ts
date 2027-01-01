import type { Answer, TradeQuery } from '../../../shared/poe2/trade'
import { createKeptWorth } from './kept-worth'
import { KEEP_BASE_MS } from './search-keys'

/** What each search of a value brought, to show it without asking the site again. */
export function createFoundBefore(now: () => number) {
  const { keep, known } = createKeptWorth<Answer>(now)
  return {
    of: (query: TradeQuery): Answer | null => known(JSON.stringify(query)),
    note(query: TradeQuery, answer: Answer): void {
      keep(JSON.stringify(query), answer, KEEP_BASE_MS)
    }
  }
}
