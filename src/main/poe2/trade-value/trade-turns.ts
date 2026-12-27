import { setTimeout as delay } from 'node:timers/promises'
import { askedToWait, freeAgain, NO_LIMITS, type TradeLimits } from './trade-limits'
import type { Answer, TradeSite } from './trade-site'

const MINUTE = 60_000
export const STOP_MS = 6 * 60 * MINUTE
/** Between two searches, whatever the site allows. */
export const BETWEEN_MS = 5_000
/** Longer than this the person is told instead of kept waiting. */
const SHORT_WAIT_MS = 8_000

export type TradeTurnsOutside = {
  readonly site: TradeSite
  readonly league: string
  readonly remember: () => Promise<TradeLimits>
  readonly save: (limits: TradeLimits) => Promise<void>
  readonly now?: () => number
  readonly wait?: (ms: number) => Promise<unknown>
}

/** Why nothing may be asked now. `until` is in ms. */
export type Held =
  | { readonly is: 'wait' | 'stopped'; readonly until: number }
  | { readonly is: 'league' }
export type NotAnswered = Held | { readonly is: 'failed'; readonly badSearch?: boolean }

/** The one line to the trade site: one question at a time, and the same limits, pauses and stops for
 *  whoever asks. */
export function createTradeTurns(outside: TradeTurnsOutside) {
  const { site, league } = outside
  const now = outside.now ?? Date.now
  const wait = outside.wait ?? delay
  let limits = NO_LIMITS
  let ready: Promise<void> | null = null
  let isBusy = false
  const first: (() => Promise<void>)[] = []
  const after: (() => Promise<void>)[] = []

  async function goOn(): Promise<void> {
    if (isBusy) {
      return
    }
    isBusy = true
    for (let next = first.shift() ?? after.shift(); next; next = first.shift() ?? after.shift()) {
      await next()
    }
    isBusy = false
  }

  async function limit(change: Partial<TradeLimits>): Promise<void> {
    limits = { ...limits, ...change }
    await outside
      .save(limits)
      .catch((error: unknown) => console.warn('[poe2] the trade limits were not kept', error))
  }

  return {
    site,
    league,
    now,
    wait,
    limit,
    /** Alone with the site while `work` lasts. What the person copied goes ahead of what the AI asks. */
    inTurn<T>(who: 'copied' | 'ai', work: () => Promise<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        const turn = async (): Promise<void> => {
          try {
            ready ??= outside.remember().then((was) => {
              limits = was
            })
            await ready
            resolve(await work())
          } catch (error) {
            reject(error)
          }
        }
        ;(who === 'copied' ? first : after).push(turn)
        void goOn()
      })
    },
    /** In ms, when the next of these may be asked; now or before when it already may. */
    freeAt: (of: 'search' | 'read'): number =>
      of === 'read' ? limits.read : Math.max(limits.search, limits.read),
    /** The site refused, or no longer knows the league. */
    stopped(): Held | null {
      const { stoppedUntil: until, unknownLeague } = limits
      // The app of another league asks again.
      if (until > now() && (unknownLeague === null || unknownLeague === league)) {
        return unknownLeague === null ? { is: 'stopped', until } : { is: 'league' }
      }
      return null
    },
    /** Also when the wait is too long to keep the person waiting. */
    held(): Held | null {
      const until = Math.max(limits.search, limits.read)
      return this.stopped() ?? (until - now() > SHORT_WAIT_MS ? { is: 'wait', until } : null)
    },
    /** What an answer changes for the next questions. Gives what went wrong, or null when it came well. */
    async learn(of: 'search' | 'read', answer: Answer<unknown>): Promise<NotAnswered | null> {
      const later = (until: number): Partial<TradeLimits> => ({ [of]: Math.max(limits[of], until) })
      if (answer.headers) {
        await limit(later(freeAgain(answer.headers, now())))
      }
      switch (answer.is) {
        case 'ok':
          return null
        case 'too-many': {
          const until = Math.max(askedToWait(answer.headers, now()), limits[of])
          await limit({ search: until, read: until })
          return { is: 'wait', until }
        }
        case 'refused':
        case 'league': {
          const until = now() + STOP_MS
          const isLeague = answer.is === 'league'
          await limit({ stoppedUntil: until, unknownLeague: isLeague ? league : null })
          return isLeague ? { is: 'league' } : { is: 'stopped', until }
        }
        case 'failed':
          if (!answer.ofSite) {
            await limit(later(now() + BETWEEN_MS))
          }
          return { is: 'failed', ...(answer.badSearch && { badSearch: true }) }
      }
    }
  }
}

export type TradeTurns = ReturnType<typeof createTradeTurns>
