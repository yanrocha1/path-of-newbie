// Somebody who plays with the search beside the bag: item after item, each of them another one.
import { readTradeStats, type CopiedWorth } from '../../../shared/poe2/trade'
import { countingSite, MINUTE, pretendTime, TOLD_LIMITS } from './counting-trade-site.test-support'
import { NO_LIMITS } from './trade-limits'
import { createTradeSite } from './trade-site'
import { createTradeTurns } from './trade-turns'
import { createTradeValueDesk } from './trade-value-desk'

export const SECOND = 1000
const STATS = readTradeStats(
  '{ ["id"] = "explicit.stat_1", ["text"] = "# to maximum Life" }, { ["id"] = "explicit.stat_2", ["text"] = "# to maximum Mana" }'
)
export const ring = (at: number): string =>
  `Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nItem Level: 75\n--------\n+${100 + 2 * at} to maximum Life\n+${100 + 3 * at} to maximum Mana`

/** With so few for sale the first search is not enough, and the app makes its second one. */
export const FEW = 7

/** When each one is copied, in seconds: some are looked at for a while, and some come five seconds apart. */
export const TEN = [0, 5, 35, 40, 80, 120, 125, 180, 185, 270]

type Waited = {
  readonly at: number
  /** Until the last value it was given, and until the first. */
  readonly for: number | null
  readonly first: number | null
  readonly said: readonly string[]
  readonly worth: CopiedWorth | undefined
}

/** `through`: what happens to a question on its way, or to its answer. */
export function playing(
  total: number,
  through: (answer: typeof fetch) => typeof fetch = (answer) => answer
) {
  const time = pretendTime()
  const site = countingSite(time, TOLD_LIMITS, total)
  const outside = {
    site: createTradeSite('http://127.0.0.1:1', through(site.fetch)),
    league: 'Pretend League',
    remember: async () => NO_LIMITS,
    save: async () => undefined,
    now: time.now,
    up: time.up,
    // A real timer may end a little before the clock says so.
    wait: (ms: number) => time.wait(Math.max(1, ms - 1))
  }
  const known = {
    stats: async () => STATS,
    uniques: async () => new Map(),
    inExalted: () => 1,
    hasOldRates: () => false
  }
  const turns = createTradeTurns(outside)
  const desk = createTradeValueDesk({ ...outside, ...known }, turns)
  const begun = time.real()
  let last = new AbortController()
  const copy = (
    text: string,
    tell: (worth: CopiedWorth) => void = () => undefined
  ): Promise<Waited> => {
    last.abort()
    const { signal } = (last = new AbortController())
    const from = time.real()
    const said: string[] = []
    let answered: number | null = null
    let first: number | null = null
    let now: CopiedWorth | undefined
    return desk
      .of(text, signal, (worth: CopiedWorth) => {
        said.push(worth.is)
        tell(worth)
        now = worth
        if (worth.is === 'range') {
          answered = time.real() - from
          first ??= answered
        }
      })
      .then(() => ({ at: from - begun, for: answered, first, said, worth: now }))
  }
  return { time, site, desk, turns, copy, signal: () => last.signal }
}

export async function copiesAt(seconds: readonly number[], total = FEW) {
  const play = playing(total)
  const all: Promise<Waited>[] = []
  for (const [at, second] of seconds.entries()) {
    await play.time.pass((second - (seconds[at - 1] ?? 0)) * SECOND)
    all.push(play.copy(ring(at)))
  }
  await play.time.pass(10 * MINUTE)
  return { ...play, waited: await Promise.all(all) }
}
