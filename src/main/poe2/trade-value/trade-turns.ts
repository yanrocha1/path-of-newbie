import { uptime } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import {
  answeredAt,
  askedToWait,
  byTheClock,
  freeFrom,
  heard,
  heldUntil,
  NO_LIMITS,
  roomAt,
  withOne,
  type TradeLimits,
  type Used
} from './trade-limits'
import type { Answer, TradeSite } from './trade-site'

const MINUTE = 60_000
export const STOP_MS = 6 * 60 * MINUTE
/** Between two searches, whatever the site allows. */
export const BETWEEN_MS = 5_000
/** Longer than this the person is told instead of kept waiting. Near a limit most pauses fit in it, and an
 *  AI behind in the line does not give up yet. */
const SHORT_WAIT_MS = 20_000

export type TradeTurnsOutside = {
  readonly site: TradeSite
  readonly league: string
  readonly remember: () => Promise<TradeLimits>
  readonly save: (limits: TradeLimits) => Promise<void>
  readonly now?: () => number
  /** Ms since the PC was turned on, which nobody can change. */
  readonly up?: () => number
  readonly wait?: (ms: number) => Promise<unknown>
}

type Question = 'search' | 'read'

/** Why nothing may be asked now. `until` is in ms. */
export type Held =
  | { readonly is: 'wait' | 'stopped'; readonly until: number }
  | { readonly is: 'league' }
export type NotAnswered = Held | { readonly is: 'failed'; readonly badSearch?: boolean }

/** The one line to the trade site: one question at a time, and the same limits, pauses and stops for
 *  whoever asks. */
export function createTradeTurns(outside: TradeTurnsOutside) {
  const { league } = outside
  const now = outside.now ?? Date.now
  const up = outside.up ?? outside.now ?? (() => uptime() * 1000)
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
    limits = { ...known(), ...change }
    await outside
      .save(limits)
      .catch((error: unknown) => console.warn('[poe2] the trade limits were not kept', error))
  }

  /** The clock may be changed at any time, and no time kept here may be wrong for it. */
  function known(wasClosed = false): TradeLimits {
    limits = byTheClock(limits, { at: now(), up: up() }, wasClosed)
    return limits
  }

  const count = (of: Question, change: (used: Used) => Used): Promise<void> => {
    const { used } = known()
    return limit({ used: { ...used, [of]: change(used[of]) } })
  }

  /** Every question is counted here, before it leaves, so none goes over whoever asks and even if the app
   *  closes in the middle. */
  const counted =
    <Q extends unknown[], T>(of: Question, question: (...asked: Q) => Promise<Answer<T>>) =>
    async (...asked: Q): Promise<Answer<T>> => {
      const room = (): number => roomAt(known().used[of], now()) - now()
      if (room() > 0 && room() <= SHORT_WAIT_MS) {
        await wait(room())
      }
      if (room() > 0) {
        return { is: 'failed', headers: null, ofSite: false }
      }
      await count(of, (used) => withOne(used, now()))
      try {
        return await question(...asked)
      } finally {
        await count(of, (used) => answeredAt(used, now()))
      }
    }
  const site: TradeSite = {
    search: counted('search', outside.site.search),
    read: counted('read', outside.site.read),
    ads: counted('read', outside.site.ads)
  }

  /** In ms, when the next of these may be asked; now or before when it already may. */
  function freeAt(of: Question): number {
    const { used, ...until } = known()
    const read = Math.max(until.read, freeFrom(used.read, now()))
    return of === 'read' ? read : Math.max(read, until.search, freeFrom(used.search, now()))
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
              known(true)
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
    freeAt,
    /** The site refused, or no longer knows the league. */
    stopped(): Held | null {
      const { stoppedUntil: until, unknownLeague } = known()
      // The app of another league asks again.
      if (until > now() && (unknownLeague === null || unknownLeague === league)) {
        return unknownLeague === null ? { is: 'stopped', until } : { is: 'league' }
      }
      return null
    },
    /** Also when the wait is too long to keep the person waiting. */
    held(): Held | null {
      const until = freeAt('search')
      return this.stopped() ?? (until - now() > SHORT_WAIT_MS ? { is: 'wait', until } : null)
    },
    /** What an answer changes for the next questions. Gives what went wrong, or null when it came well. */
    async learn(of: Question, answer: Answer<unknown>): Promise<NotAnswered | null> {
      const later = (until: number): Partial<TradeLimits> => ({ [of]: Math.max(limits[of], until) })
      const { headers } = answer
      if (headers) {
        await count(of, (used) => heard(used, headers, now()))
        await limit(later(heldUntil(headers, now())))
      }
      switch (answer.is) {
        case 'ok':
          return null
        case 'too-many': {
          const until = Math.max(askedToWait(answer.headers, now()), limits[of])
          await limit({ search: until, read: until })
          // The limits may hold the next search for longer than the site asked.
          return { is: 'wait', until: freeAt('search') }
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
