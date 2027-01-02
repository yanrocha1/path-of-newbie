import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readTradeStats, type CopiedWorth } from '../../../shared/poe2/trade'
import { ad, found, limitHeaders, read } from './pretend-trade-site.test-support'
import { NO_LIMITS, readTradeLimits, saveTradeLimits, type TradeLimits } from './trade-limits'
import { createTradeSite } from './trade-site'
import { createTradeTurns } from './trade-turns'
import { createTradeValueDesk } from './trade-value-desk'

const SECOND = 1000
export const MINUTE = 60 * SECOND
export const HOUR = 60 * MINUTE
const START = Date.parse('2030-01-01T12:00:00Z')
const ANSWERS_IN_MS = 300
const LIMITS = {
  search: '5:10:60,15:60:300,30:300:1800,600:21600:3600',
  fetch: '12:4:60,40:60:300,1000:21600:3600'
}
/** As the real site said them to the person who reported the wait. */
export const TOLD_LIMITS = { ...LIMITS, search: '5:10:60,15:60:300,30:300:1800,300:21600:3600' }
const STATS = readTradeStats(
  '{ ["id"] = "explicit.stat_1", ["text"] = "# to maximum Life" }, { ["id"] = "explicit.stat_2", ["text"] = "# to maximum Mana" }'
)
const LISTED = read(ad(1, 'exalted'), ad(1.1, 'exalted'), ad(1.2, 'exalted'), ad(1.3, 'exalted'))

/** Time that only passes when everybody is waiting for it. The PC says it with an error that can change. */
export function pretendTime() {
  let real = START
  let wrong = 0
  let turnedOnAt = START - HOUR
  const waiting: { readonly at: number; readonly wake: () => void }[] = []
  const settle = async (): Promise<void> => {
    for (let round = 0; round < 4; round += 1) {
      await new Promise((done) => setImmediate(done))
    }
  }
  return {
    real: () => real,
    now: () => real + wrong,
    up: () => real - turnedOnAt,
    setClock: (by: number): void => {
      wrong += by
    },
    restartPc: (): void => {
      turnedOnAt = real
    },
    wait: (ms: number): Promise<void> =>
      new Promise((wake) => waiting.push({ at: real + Math.max(0, ms), wake })),
    async pass(ms: number): Promise<void> {
      const end = real + ms
      await settle()
      for (;;) {
        const next = waiting.toSorted((one, other) => one.at - other.at)[0]
        if (!next || next.at > end) {
          break
        }
        waiting.splice(waiting.indexOf(next), 1)
        real = Math.max(real, next.at)
        next.wake()
        await settle()
      }
      real = end
    }
  }
}
export type PretendTime = ReturnType<typeof pretendTime>

/** Counts every question by the real time, whoever asked, and refuses for a while who goes over. */
export function countingSite(time: PretendTime, limits = LIMITS, total = 37) {
  const policyOf = (text: string) => {
    const at: number[] = []
    const windows = text.split(',').map((one) => {
      const [most, seconds, out] = one.split(':').map(Number)
      return { most: most!, seconds: seconds!, out: out!, until: 0 }
    })
    return { windows, at }
  }
  const policies = { search: policyOf(limits.search), fetch: policyOf(limits.fetch) }
  const searches: number[] = []
  const seen = { refused: 0, fullest: 0, searches, reads: 0 }
  function take(name: keyof typeof LIMITS, isApp: boolean): Response {
    const { windows, at } = policies[name]
    const now = time.real()
    at.push(now)
    const state = windows.map((one) => {
      const hits = at.filter((when) => when > now - one.seconds * SECOND).length
      if (hits > one.most && one.until <= now) {
        one.until = now + one.out * SECOND
      }
      seen.fullest = Math.max(seen.fullest, hits / one.most)
      const held = Math.max(0, Math.ceil((one.until - now) / SECOND))
      return { text: `${hits}:${one.seconds}:${held}`, held }
    })
    const held = Math.max(...state.map((one) => one.held))
    const headers = limitHeaders(name, state.map(({ text }) => text).join(','), limits[name])
    if (isApp) {
      seen.refused += held > 0 ? 1 : 0
      if (name === 'search') {
        seen.searches.push(now)
      } else {
        seen.reads += 1
      }
    }
    return held > 0
      ? new Response('{}', { status: 429, headers: { ...headers, 'Retry-After': String(held) } })
      : Response.json((name === 'search' ? found(4, total) : LISTED).body, { headers })
  }
  return {
    seen,
    /** The person, in the browser of the same PC. */
    outside: (searches = 1): void => {
      for (let one = 0; one < searches; one += 1) {
        take('search', false)
      }
    },
    fetch: async (address: string | URL | Request): Promise<Response> => {
      await time.wait(ANSWERS_IN_MS / 2)
      const answer = take(String(address).includes('/fetch/') ? 'fetch' : 'search', true)
      await time.wait(ANSWERS_IN_MS / 2)
      return answer
    }
  }
}

const ring = (at: number): string =>
  `Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nItem Level: 75\n--------\n+${100 + 2 * at} to maximum Life\n+${100 + 3 * at} to maximum Mana`

/** Somebody who copies item after item, each asking for a second search too, with the app they opened. */
export async function pretendPlayer() {
  const time = pretendTime()
  const site = countingSite(time)
  const folder = await mkdtemp(join(tmpdir(), 'poe2-pace-'))
  const answers: number[] = []
  const seen = { copies: 0, answered: 0, longestSaid: 0, answers }
  let kept: TradeLimits | null = null
  const open = (was: TradeLimits) => {
    const outside = {
      site: createTradeSite('http://127.0.0.1:1', site.fetch),
      league: 'Pretend League',
      remember: async () => was,
      save: async (limits: TradeLimits) => {
        kept = limits
      },
      now: time.now,
      up: time.up,
      wait: time.wait
    }
    const turns = createTradeTurns(outside)
    const known = {
      stats: async () => STATS,
      uniques: async () => new Map(),
      inExalted: () => 1,
      hasOldRates: () => false
    }
    return { turns, desk: createTradeValueDesk({ ...outside, ...known }, turns) }
  }
  let app = open(NO_LIMITS)
  let last = new AbortController()
  return {
    time,
    site,
    seen,
    turns: () => app.turns,
    copy(): void {
      last.abort()
      last = new AbortController()
      const { signal } = last
      const { desk } = app
      const text = ring((seen.copies += 1))
      const worths: CopiedWorth[] = []
      void desk
        .of(text, signal, (worth) => {
          // On the screen from here on, even while its second search is still in line.
          if (worth.is === 'range' && worths.every(({ is }) => is !== 'range')) {
            seen.answered += 1
            seen.answers.push(time.real())
          }
          worths.push(worth)
          if (worth.is === 'wait' || worth.is === 'stopped') {
            seen.longestSaid = Math.max(seen.longestSaid, worth.until - time.now())
          }
        })
        .then(() => {
          const worth = worths.at(-1)
          return worth?.is === 'range' ? desk.closer(text, worth, signal) : null
        })
    },
    /** What was kept is all that the next one knows. */
    async close(): Promise<void> {
      last.abort()
      await time.pass(MINUTE / 2)
      if (kept) {
        await saveTradeLimits(folder, kept)
      }
    },
    async reopen(): Promise<void> {
      app = open(await readTradeLimits(folder, time.now()))
    },
    done: () => rm(folder, { recursive: true, force: true })
  }
}
export type PretendPlayer = Awaited<ReturnType<typeof pretendPlayer>>

/** Copies at a steady pace, and `during` happens before each. */
export async function copyFor(
  player: PretendPlayer,
  copies: number,
  every: number,
  during: (at: number) => Promise<void> | void = () => undefined
): Promise<void> {
  for (let at = 0; at < copies; at += 1) {
    await during(at)
    player.copy()
    await player.time.pass(every)
  }
}

/** The longest that somebody who kept copying went without a value. */
export function longestSilence({ seen, time }: PretendPlayer): number {
  const at = [START, ...seen.answers, time.real()]
  return Math.max(...at.slice(1).map((one, before) => one - at[before]!))
}
