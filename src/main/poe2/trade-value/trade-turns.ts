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
import type { TradeQuery } from '../../../shared/poe2/trade'
import type { Answer, Found, TradeSite } from './trade-site'

/** Who wants the answer: the person, who copied it or pressed a button and is waiting, or what the app does
 *  for them by itself. */
export type AskedBy = 'person' | 'app'

const MINUTE = 60_000
export const STOP_MS = 6 * 60 * MINUTE
/** Between two searches, whatever the site allows. */
export const BETWEEN_MS: Record<AskedBy, number> = { person: 2_000, app: 5_000 }
/** After nobody answered, which is also when the same is asked once more. */
export const AFTER_SILENCE_MS = 2_000
/** Up to this the person is in line, and the search leaves by itself. Longer, they are told until when. */
const LONGEST_IN_LINE_MS = 2 * MINUTE
/** Of a pause the site asked for, or what a question already on its way may still wait for room. */
const SHORT_WAIT_MS = 20_000
/** A timer may end a hair early, and that is no reason to give up. */
const MOST_ROUNDS = 5
const MOST_MOMENTS = 100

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
export type NotAnswered =
  | Held
  | { readonly is: 'failed'; readonly badSearch?: boolean; readonly isDown?: true }

/** No room came in time for a question already on its way: nothing was asked. */
const NO_ROOM = 'no-room'

/** What comes of a question that goes by its turn. */
export type Asked<T> = Answer<T> | { readonly is: typeof NO_ROOM; readonly headers: null }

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
  /** Whose turn it is. */
  let running: AskedBy = 'person'
  const first: (() => Promise<void>)[] = []
  /** What the app does by itself: `leave` once the person ahead takes longer than it may. */
  let after: {
    readonly turn: () => Promise<void>
    readonly leavesAt: number
    readonly leave: () => void
  }[] = []
  /** Until when the person who has the turn is in line. */
  let inLineUntil = 0

  function letGo(): void {
    const late = after.filter(({ leavesAt }) => leavesAt < inLineUntil)
    after = after.filter((one) => !late.includes(one))
    late.forEach(({ leave }) => leave())
  }

  async function goOn(): Promise<void> {
    if (isBusy) {
      return
    }
    isBusy = true
    const following = (): (() => Promise<void>) | undefined => first.shift() ?? after.shift()?.turn
    for (let next = following(); next; next = following()) {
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
    async (...asked: Q): Promise<Asked<T>> => {
      const room = (): number => roomAt(known().used[of], now()) - now()
      for (let round = 0; round < MOST_ROUNDS && room() > 0 && room() <= SHORT_WAIT_MS; round++) {
        await wait(room())
      }
      if (room() > 0) {
        return { is: NO_ROOM, headers: null }
      }
      await count(of, (used) => withOne(used, now()))
      try {
        return await question(...asked)
      } finally {
        await count(of, (used) => answeredAt(used, now()))
      }
    }
  /** The searches the site did not take, until the app is closed: as they are, they never go again. */
  const bad = new Set<string>()
  const isBad = (query: TradeQuery): boolean => bad.has(JSON.stringify(query))
  const search = counted('search', outside.site.search)
  const site = {
    search: async (...asked: Parameters<TradeSite['search']>): Promise<Asked<Found>> => {
      const [query] = asked
      if (isBad(query)) {
        return { is: 'failed', headers: null, ofSite: true, badSearch: true }
      }
      const answer = await search(...asked)
      if (answer.is === 'failed' && answer.badSearch) {
        bad.add(JSON.stringify(query))
      }
      return answer
    },
    read: counted('read', outside.site.read),
    ads: counted('read', outside.site.ads)
  }

  function freeSeenAt(at: number, of: Question, by: AskedBy): number {
    const { used, ...until } = known()
    const read = Math.max(until.read, freeFrom(used.read, at))
    if (of === 'read') {
      return read
    }
    // The person waits less after the app than the app does after the person.
    const pause = by === 'app' ? (used.search.own.at(-1) ?? 0) + BETWEEN_MS.app : 0
    return Math.max(read, until.search, pause, freeFrom(used.search, at))
  }

  /** In ms, when the next of these may be asked; now or before when it already may. By then the oldest ones
   *  left their window and what is left is spread anew, so it is asked of that moment too: what is told is
   *  when it really goes. */
  function freeAt(of: Question, by: AskedBy = running): number {
    let at = freeSeenAt(now(), of, by)
    for (let round = 0; round < MOST_MOMENTS && at > now(); round++) {
      const then = freeSeenAt(at, of, by)
      if (then <= at) {
        break
      }
      at = then
    }
    return at
  }

  /** So long, or until whoever waits gives up. */
  async function rest(ms: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted) {
      return
    }
    let leave = (): void => undefined
    const left = new Promise<void>((done) => (leave = done))
    signal.addEventListener('abort', leave)
    await Promise.race([wait(ms), left])
    signal.removeEventListener('abort', leave)
  }

  /** In line until the site may be asked, and `say` is told until when. Whoever gives up leaves it at once. */
  async function untilFree(signal: AbortSignal, say: (until: number) => void): Promise<void> {
    for (
      let round = 0;
      round < MOST_ROUNDS && !signal.aborted && freeAt('search') > now();
      round++
    ) {
      inLineUntil = freeAt('search')
      say(inLineUntil)
      letGo()
      await rest(inLineUntil - now(), signal)
    }
    inLineUntil = 0
  }

  return {
    site,
    league,
    now,
    wait,
    rest,
    isBad,
    limit,
    untilFree,
    /** Alone with the site while `work` lasts. What the person asks goes ahead of what the app does by
     *  itself, which may leave the line: `late` is said when its turn cannot come until `at`. */
    inTurn<T>(
      by: AskedBy,
      work: () => Promise<T>,
      late?: { readonly at: number; readonly say: () => T }
    ): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        const turn = async (): Promise<void> => {
          running = by
          try {
            ready ??= outside.remember().then((was) => {
              limits = was
              known(true)
            })
            await ready
            resolve(await work())
          } catch (error) {
            reject(error)
          } finally {
            running = 'person'
          }
        }
        if (by === 'person') {
          first.push(turn)
        } else {
          after.push({
            turn,
            leavesAt: late?.at ?? Infinity,
            leave: () => late && resolve(late.say())
          })
          letGo()
        }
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
      const { search, read } = known()
      // What the site asked for is told. Only the app's own caution is waited for in line.
      const isLong =
        Math.max(search, read) - now() > SHORT_WAIT_MS || until - now() > LONGEST_IN_LINE_MS
      return this.stopped() ?? (isLong ? { is: 'wait', until } : null)
    },
    /** What an answer changes for the next questions. Gives what went wrong, or null when it came well. */
    async learn(of: Question, answer: Asked<unknown>): Promise<NotAnswered | null> {
      const later = (until: number): Partial<TradeLimits> => ({ [of]: Math.max(limits[of], until) })
      const { headers } = answer
      if (headers) {
        await count(of, (used) => heard(used, headers, now()))
        await limit(later(heldUntil(headers, now())))
      }
      switch (answer.is) {
        case 'ok':
          return null
        case NO_ROOM:
          return { is: 'wait', until: freeAt(of) }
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
            await limit(later(now() + AFTER_SILENCE_MS))
          }
          return {
            is: 'failed',
            ...(answer.badSearch && { badSearch: true }),
            ...(answer.isDown && { isDown: true })
          }
      }
    }
  }
}

export type TradeTurns = ReturnType<typeof createTradeTurns>
