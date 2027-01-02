import type { Listed, TradeQuery } from '../../../shared/poe2/trade'
import type { TradeAd } from '../../../shared/poe2/trade-tools'
import type { Found } from '../trade-value/trade-site'
import { stopSignal } from './stop-signal'
import {
  BETWEEN_MS,
  type Asked,
  type NotAnswered,
  type TradeTurns
} from '../trade-value/trade-turns'

const MINUTE = 60_000
/** Together, whatever the AI asks for: well under what the site allows, so that what the person copies
 *  still finds room. */
const MOST_SEARCHES = 8
/** Confirming a link leaves the rest of them for looking for items. */
const MOST_BEFORE_CHECKING = 5
const SEARCHES_IN_MS = 5 * MINUTE
/** The rest of the pause between two searches, when an AI chose quickly. */
const SOON_MS = 2_500
/** A set asks many times in a row: this long since anything the AI last asked. */
export const BETWEEN_OF_SET_MS = 10_000
/** An AI program gives up on a tool that takes longer than half a minute. */
export const MOST_WAIT_MS = 22_000

export type Came<T> = { readonly is: 'ok'; readonly value: T } | NotAnswered

/** The AI's side of the line to the trade site. Each question is a turn of its own, and it waits for the
 *  site out of the line, so a copied item always goes ahead. */
export function createAskingForAi(turns: TradeTurns) {
  const { site, league, now, wait } = turns
  let searches: readonly number[] = []
  let last = -Infinity

  async function ask<T>(
    of: 'search' | 'read',
    question: () => Promise<Asked<T>>,
    giveUpAt: number,
    { most = MOST_SEARCHES, after = 0 } = {}
  ): Promise<Came<T>> {
    const stop = stopSignal.getStore()
    for (;;) {
      const came = await turns.inTurn(
        'app',
        async (): Promise<Came<T> | { readonly at: number }> => {
          if (stop?.aborted) {
            return { is: 'failed' }
          }
          const stopped = turns.stopped()
          if (stopped) {
            return stopped
          }
          searches = searches.filter((at) => at > now() - SEARCHES_IN_MS)
          const isMany = of === 'search' && searches.length >= most
          const at = Math.max(
            turns.freeAt(of),
            last + after,
            isMany ? searches.at(-most)! + SEARCHES_IN_MS : 0
          )
          if (at > now()) {
            return { at }
          }
          if (of === 'search') {
            searches = [...searches, now()]
            // Kept before the question, so not even a crash in the middle asks twice in a row.
            await turns.limit({ search: now() + BETWEEN_MS.person })
          }
          last = now()
          const answer = await question()
          const wrong = await turns.learn(of, answer)
          return answer.is === 'ok'
            ? { is: 'ok', value: answer.value }
            : (wrong ?? { is: 'failed' })
        },
        // Somebody the person is waiting for has the line.
        { at: giveUpAt, say: (): NotAnswered => ({ is: 'wait', until: turns.freeAt(of, 'app') }) }
      )
      if (!('at' in came)) {
        return came
      }
      if (came.at > giveUpAt) {
        return { is: 'wait', until: came.at }
      }
      await wait(came.at - now())
    }
  }

  return {
    search: (
      query: TradeQuery,
      giveUpAt: number,
      price: 'asc' | 'desc',
      after = 0
    ): Promise<Came<Found>> =>
      ask('search', () => site.search(query, league, price), giveUpAt, { after }),
    ads: (found: Found, giveUpAt: number, after = 0): Promise<Came<readonly TradeAd[]>> =>
      ask('read', () => site.ads(found), giveUpAt, { after }),
    /** Only their prices, for what the player sells. */
    listed: (found: Found, giveUpAt: number): Promise<Came<readonly Listed[]>> =>
      ask('read', () => site.read(found), giveUpAt),
    /** These two hardly wait for the site: either it may be asked at this moment or it is not. */
    searchSoon: (query: TradeQuery): Promise<Came<Found>> =>
      ask('search', () => site.search(query, league), now() + SOON_MS, {
        most: MOST_BEFORE_CHECKING
      }),
    adsNow: (found: Found): Promise<Came<readonly TradeAd[]>> =>
      ask('read', () => site.ads(found), now())
  }
}

export type AskingForAi = ReturnType<typeof createAskingForAi>
