import type { Answer, Listed, TradeQuery } from '../../../shared/poe2/trade'
import { createKeptWorth } from './kept-worth'
import type { Found } from './trade-site'
import {
  AFTER_SILENCE_MS,
  BETWEEN_MS,
  type Asked as Came,
  type NotAnswered,
  type TradeTurns
} from './trade-turns'

const MINUTE = 60_000
/** The one more try of a dropped connection waits no longer than this for its turn. */
const LONGEST_RETRY_MS = 10_000

export function createTradeAnswers(
  { site, league, now, learn, limit, rest, freeAt }: TradeTurns,
  /** Given what was read, whole. */
  seen?: (raw: unknown) => void
) {
  /** Not finished, because another copy came: the same item copied again goes on from here. */
  const unread = createKeptWorth<Found>(now)

  /** A connection that dropped, or a site that is down, is asked once more by itself. Null when the person
   *  copied another item in the middle. */
  async function asked<T>(
    of: 'search' | 'read',
    question: () => Promise<Came<T>>,
    signal: AbortSignal
  ): Promise<{ readonly is: 'ok'; readonly value: T } | NotAnswered | null> {
    for (let isAgain = false; ; isAgain = true) {
      const answer = await question()
      const wrong = await learn(of, answer)
      if (answer.is === 'ok') {
        return wrong ?? { is: 'ok', value: answer.value }
      }
      const until = Math.max(now() + AFTER_SILENCE_MS, freeAt(of))
      const isLost = wrong?.is === 'failed' && wrong.isDown
      if (!isLost || isAgain || until - now() > LONGEST_RETRY_MS) {
        return wrong ?? { is: 'failed' }
      }
      await rest(until - now(), signal)
      if (signal.aborted) {
        return null
      }
    }
  }

  /** One search and its reading. Null when the person copied another item in the middle. */
  return async function answerTo(
    search: TradeQuery,
    key: string,
    signal: AbortSignal
  ): Promise<Answer | NotAnswered | null> {
    let found = unread.known(key)
    unread.forget(key)
    if (!found) {
      const answer = await asked(
        'search',
        async () => {
          // Kept before the question, so not even a crash in the middle asks twice in a row.
          await limit({ search: now() + BETWEEN_MS.person })
          // Let finish even when the person copies another: what the site says of its limits is in the answer.
          return site.search(search, league)
        },
        signal
      )
      if (answer?.is !== 'ok') {
        return answer
      }
      found = answer.value
    }
    if (found.items.length === 0) {
      return { total: 0, listed: [] }
    }
    if (signal.aborted) {
      unread.keep(key, found, MINUTE)
      return null
    }
    const { total } = found
    const ids = found
    const listed = await asked('read', () => site.read(ids, seen), signal)
    if (!listed) {
      unread.keep(key, found, MINUTE)
    }
    return listed?.is === 'ok' ? { total, listed: listed.value } : listed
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
